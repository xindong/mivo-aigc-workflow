#!/usr/bin/env python3
"""
把「AIGC 模板库」归档（aigc-all-data.json）转换成本项目的标准工作流中间格式（IR）。

用法：python3 -I scripts/convert-templates.py <aigc-all-data.json> <输出目录>
（同目录 translations.json 提供英文模板的中文名称与简介；输出的两个 JSON 复制到 src/lib/workflows/data/）
输出：
  imported-templates.json  各平台模板转换后的工作流 IR（由 src/lib/workflows/imported-templates.ts 在运行时展开为 WorkflowSpec）
  skills.json              Agent Skill（纯提示词片段）库，供 LLM 节点按 id 注入 system
  report.json              转换统计与跳过原因

IR 约定：
  - 提示词里用 {{S:slotKey}} 引用输入项，{{N:nodeId}} 引用上游 LLM 节点的文本输出
  - 节点 inputs 里的媒体引用：{"ref":"S:key"|"N:id","label":"..."}
"""
import hashlib
import os
import json
import re
import sys
from collections import Counter, defaultdict

SRC, OUT = sys.argv[1], sys.argv[2]
data = json.load(open(SRC))["assets"]

report = {"converted": Counter(), "skipped": defaultdict(list)}
workflows = []
skills = []


def skip(source, name, why):
    report["skipped"][f"{source}:{why}"].append(name)


def cl(s):
    return (s or "").replace("\r\n", "\n").replace("\r", "\n").strip()


# ───────────────────────── 分组 ─────────────────────────
GROUP_RULES = [
    ("短剧影视", r"短剧|剧情|剧本|分镜|电影|预告|MV|影视|漫剧|镜头|storyboard|drama|film|cinema|trailer|episode|story"),
    ("电商营销", r"电商|带货|广告|产品|商品|营销|主图|详情|促销|开箱|推广|卖货|ad\b|product|commerce|promo|sell|shop|unbox"),
    ("角色人像", r"角色|人物|人像|形象|三视图|乙游|情人|IP|表情|试镜|试衣|穿搭|换装|character|portrait|avatar|outfit|fashion|model"),
    ("漫画动画", r"漫画|动漫|动画|番剧|二次元|漫|anime|comic|manga|cartoon|animation"),
    ("品牌设计", r"品牌|Logo|logo|VI|设计|图标|字体|包装|海报|poster|brand|icon|design|typograph|packaging"),
    ("场景空间", r"场景|建筑|室内|空间|地图|环境|景观|scene|architect|interior|environment"),
    ("特效创意", r"特效|变身|转场|魔法|赛博|创意|滤镜|风格|effect|transition|magic|style|vfx"),
]


def group_of(*texts):
    t = " ".join(x for x in texts if x)
    for g, rx in GROUP_RULES:
        if re.search(rx, t, re.I):
            return g
    return "其他创作"


# ───────────────────────── 目标能力映射 ─────────────────────────
def image_target(model):
    m = (model or "").lower()
    if "gpt" in m:
        return "image.gpt"
    if "seedream" in m or "high_aes" in m or "doubao" in m:
        return "image.seedream"
    return "image.nano-banana"


def video_target(model):
    m = (model or "").lower()
    if "kling" in m:
        return "video.kling-4.0"
    if "minimax" in m or "hailuo" in m:
        return "video.minimax-h3"
    return "video.seedance-2.5"


def req_text(kind, p):
    """把节点参数转成自然语言要求，交给路由编译。"""
    parts = []
    ratio = p.get("aspectRatio") or p.get("ratio") or p.get("aspect_ratio")
    if ratio and ratio not in ("auto", "custom"):
        parts.append(f"画幅 {ratio}")
    size = p.get("imageSize") or p.get("image_size") or p.get("size") or p.get("resolution")
    if size and isinstance(size, str) and size not in ("auto",):
        parts.append(f"分辨率 {size}")
    if kind == "video":
        dur = p.get("duration")
        if isinstance(dur, (int, float)) and dur > 0:
            parts.append(f"时长 {int(dur)} 秒")
        if p.get("generateAudio") is True or p.get("generate_audio") is True:
            parts.append("生成同步音效")
    return "，".join(parts)


# ───────────────────────── IR 构造器 ─────────────────────────
class WF:
    def __init__(self, wid, name, summary, group, tags):
        self.d = {
            "id": wid,
            "name": name,
            "summary": summary,
            "group": group,
            "tags": tags,
            "slots": [],
            "nodes": [],
            "outputs": [],
        }
        self._n = 0
        self._s = 0

    def slot(self, kind, label, **kw):
        self._s += 1
        key = f"in{self._s}"
        s = {"key": key, "kind": kind, "label": label[:40] or f"输入 {self._s}"}
        s.update({k: v for k, v in kw.items() if v not in (None, "", [])})
        self.d["slots"].append(s)
        return key

    def node(self, kind, title, prompt, **kw):
        self._n += 1
        nid = f"n{self._n}"
        n = {"id": nid, "kind": kind, "title": title[:40], "prompt": prompt}
        n.update({k: v for k, v in kw.items() if v not in (None, "", [])})
        self.d["nodes"].append(n)
        return nid


def finalize(wf, source, outs):
    d = wf.d
    d["outputs"] = outs
    nodes = {n["id"]: n for n in d["nodes"]}
    if not outs or any(o not in nodes for o in outs):
        return None
    if not any(n["kind"] in ("image", "video") for n in d["nodes"]) and not any(n["kind"] == "llm" for n in d["nodes"]):
        return None
    d["source"] = source
    return d


def strip_tag(t):
    return re.sub(r"^\s*\[[^\]]{0,12}\]\s*", "", t or "").strip()


# ───────────────────────── TapNow ─────────────────────────
def convert_tapnow(a):
    j = a["json"]
    name = (j.get("display_name") or a["name"]).strip()
    nodes = j.get("nodes") or []
    if not nodes:
        return skip("TapNow", name, "无节点")
    byid = {n["id"]: n for n in nodes}
    deps = defaultdict(list)  # target -> [source]
    seen = set()
    for e in j.get("edges") or []:
        s, t = e.get("source"), e.get("target")
        if s in byid and t in byid and s != t and (s, t) not in seen:
            seen.add((s, t))
            deps[t].append(s)
    # 拓扑序
    order, mark = [], {}

    def visit(i):
        if mark.get(i) == 2:
            return True
        if mark.get(i) == 1:
            return False
        mark[i] = 1
        for p in deps[i]:
            if not visit(p):
                return False
        mark[i] = 2
        order.append(i)
        return True

    for n in nodes:
        if not visit(n["id"]):
            return skip("TapNow", name, "含环")

    proc = [n for n in nodes if n["role"] in ("generation", "processing_requires_adapter")]
    if not proc:
        return skip("TapNow", name, "无处理节点")
    if len(proc) > 40:
        return skip("TapNow", name, "节点过多")

    wf = WF(f"wf.tn.{hashlib.sha1(j['id'].encode()).hexdigest()[:8]}", name, cl(j.get("description"))[:200], "", [])
    ref = {}  # node id -> ("S", key, kind) | ("N", nid, kind)
    idx = Counter()
    for nid in order:
        n = byid[nid]
        role = n["role"]
        ntype = n["node_type"]
        title = strip_tag(n.get("title"))
        if role == "asset_input":
            if ntype != "image":
                return skip("TapNow", name, "含视频/音频输入")
            key = wf.slot("image", title or "参考图", required=True)
            ref[nid] = ("S", key, "image", title or "参考图")
            continue
        if role == "text_input_or_instruction":
            txt = cl(n.get("text"))
            tag = re.match(r"^\[([^\]]{1,30})\]", txt)
            body = re.sub(r"^\[[^\]]{1,30}\]\s*", "", txt).strip()
            is_input = bool(re.match(r"^\s*\[\d+\]", n.get("title") or "")) or len(body) <= 300
            if is_input:
                key = wf.slot(
                    "text",
                    title or (tag.group(1) if tag else "文本输入"),
                    required=False,
                    default=body,
                    placeholder=(title or "")[:60],
                )
                ref[nid] = ("S", key, "text", (tag.group(1) if tag else title) or "输入")
            else:
                ref[nid] = ("C", body, "text", (tag.group(1) if tag else title) or "说明")
            continue
        # 处理节点
        ups = deps[nid]
        prompt = cl(n.get("prompt"))
        if prompt.lower() in ("generate", "无需操作"):
            prompt = ""
        params = n.get("params") or {}
        texts, medias = [], []
        for u in ups:
            r = ref.get(u)
            if not r:
                continue
            if r[2] == "text":
                texts.append(r)
            else:
                medias.append(r)
        # 文本上游：以「【名称】值」附加
        blocks = []
        for r in texts:
            if r[0] == "S":
                blocks.append(f"【{r[3]}】\n{{{{S:{r[1]}}}}}")
            elif r[0] == "N":
                blocks.append(f"【{r[3]}】\n{{{{N:{r[1]}}}}}")
            else:
                blocks.append(f"【{r[3]}】\n{r[1]}")
        if ntype == "text":
            kind = "llm"
            full = "\n\n".join(x for x in [prompt] + blocks if x) or "请根据上游内容输出结果"
        else:
            kind = "image" if ntype == "image" else "video"
            if not prompt:
                prompt = {"image": "根据以下内容生成图片", "video": "根据以下内容与参考图生成视频"}[kind]
            full = "\n\n".join(x for x in [prompt] + blocks if x)
        inputs = [{"ref": f"{r[0]}:{r[1]}", "label": r[3]} for r in medias if r[0] in ("S", "N")]
        idx[kind] += 1
        label = {"llm": "文本生成", "image": "图片生成", "video": "视频生成"}[kind]
        nt = title if title and title not in ("无需操作", "\\") and not title.startswith("\\") else f"{label} {idx[kind]}"
        nt = re.sub(r"^[√✓\\]+\s*", "", nt) or f"{label} {idx[kind]}"
        node_kw = {"inputs": inputs}
        if kind == "image":
            node_kw.update(target=image_target(params.get("model")), req=req_text("image", params))
        elif kind == "video":
            node_kw.update(target=video_target(params.get("model")), req=req_text("video", params))
        new = wf.node(kind, nt, full, **node_kw)
        ref[nid] = ("N", new, "text" if kind == "llm" else kind, nt)

    out_deg = Counter(s for t in deps for s in deps[t] if byid[t]["role"] in ("generation", "processing_requires_adapter"))
    sinks = [byid[i] for i in order if byid[i]["role"] in ("generation", "processing_requires_adapter") and out_deg[i] == 0]
    media_sinks = [ref[s["id"]][1] for s in sinks if ref[s["id"]][2] in ("image", "video")]
    outs = media_sinks or [ref[s["id"]][1] for s in sinks]
    cats = " ".join(j.get("categories") or [])
    wf.d["group"] = group_of(name, cats, " ".join(j.get("tags") or []), cl(j.get("description"))[:100])
    wf.d["tags"] = [t for t in (j.get("categories") or [])][:4]
    return finalize(wf, "TapNow", outs)


# ───────────────────────── BytePlus ─────────────────────────
def convert_byteplus(a):
    j = a["json"]
    name = a["name"]
    prompt = (j.get("graph") or {}).get("ba_extra", {}).get("prompt") or {}
    titles = {}
    for n in (j.get("graph") or {}).get("nodes") or []:
        titles[str(n.get("id"))] = (n.get("meta") or {}).get("title") or ""
    if not prompt:
        return skip("BytePlus", name, "无执行图")
    nodes = {k: v for k, v in prompt.items()}

    def links(inputs):
        return {k: v for k, v in inputs.items() if isinstance(v, list) and len(v) == 2 and str(v[0]) in nodes}

    # 拓扑
    order, mark = [], {}

    def visit(i):
        if mark.get(i) == 2:
            return True
        if mark.get(i) == 1:
            return False
        mark[i] = 1
        for _, v in links(nodes[i]["inputs"]).items():
            if not visit(str(v[0])):
                return False
        mark[i] = 2
        order.append(i)
        return True

    for k in nodes:
        if not visit(k):
            return skip("BytePlus", name, "含环")
    proc = [k for k in nodes if nodes[k]["class_type"] in ("BALLMText", "BALLMImage", "BALLMVideo")]
    if not proc or len(proc) > 40:
        return skip("BytePlus", name, "无处理节点/过多")
    wf = WF(f"wf.bp.{hashlib.sha1(j['id'].encode()).hexdigest()[:8]}", name, cl(j.get("description"))[:200], "", [])
    ref = {}
    cnt = Counter()
    sink_cands = set(proc)
    for k in order:
        v = nodes[k]
        ct = v["class_type"]
        inp = v["inputs"]
        if ct in ("BAFileLoad", "LoadImage"):
            ftype = inp.get("type", "image")
            f = str(inp.get("file", ""))
            if ftype in ("video", "audio") or re.search(r"\.(mp4|mov|mp3|wav|webm)$", f, re.I):
                return skip("BytePlus", name, "含视频/音频输入")
            title = titles.get(k) or f"参考图 {len(wf.d['slots']) + 1}"
            key = wf.slot("image", title, required=True)
            ref[k] = ("S", key, "image", title)
            continue
        if ct not in ("BALLMText", "BALLMImage", "BALLMVideo"):
            return skip("BytePlus", name, f"含不支持节点 {ct}")
        up = links(inp)
        # imageN 排序 → 图像序号
        img_keys = sorted([x for x in inp if re.fullmatch(r"image\d+", x)], key=lambda s: int(s[5:]))
        medias = []
        img_no = {}
        for ik in img_keys:
            if ik in up:
                r = ref.get(str(up[ik][0]))
                if r and r[2] in ("image",):
                    medias.append({"ref": f"{r[0]}:{r[1]}", "label": r[3]})
                    img_no[ik] = len(medias)
        if any(re.fullmatch(r"(video|audio)\d+", x) and x in up for x in inp):
            return skip("BytePlus", name, "含视频/音频引用")
        txt_vals = {}
        meta_vals = (v.get("ba_meta") or {}).get("default_value_map") or {}
        for tk in [x for x in inp if re.fullmatch(r"(text|prompt)\d+", x)]:
            if tk in up:
                r = ref.get(str(up[tk][0]))
                if r:
                    txt_vals[tk] = f"{{{{{r[0]}:{r[1]}}}}}"
            else:
                mv = (meta_vals.get(tk) or {}).get("values") or []
                lit = cl(mv[0]) if mv and isinstance(mv[0], str) else cl(inp.get(tk) if isinstance(inp.get(tk), str) else "")
                key = wf.slot("text", f"文本输入 {len(wf.d['slots']) + 1}", required=False, default=lit)
                txt_vals[tk] = f"{{{{S:{key}}}}}"
        up_prompt = cl(inp.get("user_prompt"))

        def sub(m):
            typ, nm = m.group(1), m.group(2)
            if typ == "image":
                return f"图像{img_no.get(nm, '')}"
            return txt_vals.get(nm, "")

        full = re.sub(r"<@(\w+)/(\w+)>", sub, up_prompt)
        # 其余未被引用的文本上游追加
        for tk, tv in txt_vals.items():
            if tv not in full:
                full += f"\n\n{tv}"
        model = ""
        try:
            m = json.loads(inp.get("model") or "{}")
            model = m.get("key") or m.get("model_name") or m.get("model") or ""
        except Exception:
            model = str(inp.get("model") or "")
        extra = inp.get("extra_inputs") or {}
        kind = {"BALLMText": "llm", "BALLMImage": "image", "BALLMVideo": "video"}[ct]
        cnt[kind] += 1
        title = (titles.get(k) or "").strip() or {"llm": "文本生成", "image": "图片生成", "video": "视频生成"}[kind] + f" {cnt[kind]}"
        kw = {"inputs": medias}
        if kind == "image":
            kw.update(target=image_target(model), req=req_text("image", extra))
        elif kind == "video":
            kw.update(target=video_target(model), req=req_text("video", extra))
        new = wf.node(kind, title, full or "请根据输入生成结果", **kw)
        ref[k] = ("N", new, "text" if kind == "llm" else kind, title)
        for _, vv in up.items():
            sink_cands.discard(str(vv[0]))
    outs = [ref[k][1] for k in proc if k in sink_cands]
    media = [o for o in outs if next(n for n in wf.d["nodes"] if n["id"] == o)["kind"] in ("image", "video")]
    wf.d["group"] = group_of(name, cl(j.get("description"))[:100])
    wf.d["tags"] = []
    return finalize(wf, "BytePlus", media or outs)


# ───────────────────────── Lovart ─────────────────────────
def convert_lovart(a):
    j = a["json"]
    parent = (j.get("parentCollection") or {}).get("title") or ""
    title = j.get("title") or a["name"]
    tpl = ((j.get("inputTemplate") or {}).get("zh") or "").strip()
    if not tpl:
        return skip("Lovart", a["name"], "无提示词模板")
    name = f"{parent} · {title}" if parent and parent not in title else title
    wf = WF(f"wf.lv.{j['itemId']}", name, cl(j.get("description"))[:200], "", [])
    keymap = {}
    img_keys = []
    for q in j.get("questions") or []:
        zh = (q.get("i18n") or {}).get("zh") or {}
        label = zh.get("title") or q["key"]
        typ = q.get("type")
        if typ == "IMAGE_UPLOAD":
            key = wf.slot("image", label, required=bool(q.get("required")))
            keymap[q["key"]] = (key, "image")
            img_keys.append((key, label))
        elif typ in ("TEXT", "TEXTAREA"):
            key = wf.slot("text", label, required=bool(q.get("required")), placeholder=zh.get("placeholder", "")[:100])
            keymap[q["key"]] = (key, "text")
        else:
            opts = [o.get("label") if isinstance(o, dict) else str(o) for o in (zh.get("options") or q.get("options") or [])]
            if opts:
                key = wf.slot("choice", label, options=opts, default=opts[0])
                keymap[q["key"]] = (key, "text")
            else:
                key = wf.slot("text", label, required=False, placeholder=zh.get("placeholder", "")[:100])
                keymap[q["key"]] = (key, "text")
    prompt = re.sub(r"\{\{(\w+)\}\}", lambda m: "{{S:%s}}" % keymap[m.group(1)][0] if m.group(1) in keymap and keymap[m.group(1)][1] == "text" else "", tpl)
    if not any(s["kind"] == "image" for s in wf.d["slots"]) and not re.search(r"\{\{S:", prompt):
        return skip("Lovart", a["name"], "无可填项")
    inputs = [{"ref": f"S:{k}", "label": l} for k, l in img_keys]
    nid = wf.node("image", title, prompt, inputs=inputs, target="image.gpt", req="严格遵循提示词中的排版与风格要求，无多余水印")
    wf.d["group"] = group_of(parent, title)
    wf.d["tags"] = [parent] if parent else []
    return finalize(wf, "Lovart", [nid])


# ───────────────────────── 小云雀 ─────────────────────────
XYQ_KIND = {
    "剧情广告": "video", "品牌大片": "video", "节点营销": "video", "达人带货": "video", "音乐MV创作": "video",
    "图文动画": "video", "知识类视频生成": "video", "西安溜达节商家模板": "video", "运镜生成-推拉摇移": "video",
    "首尾帧生视频": "video",
    "三视图生成": "image", "品牌VI手册制作": "image", "H5海报长图制作": "image", "万物一页纸": "image",
    "图片多尺寸延展": "image", "品牌Logo制作": "image",
    "提示词提取": "text", "分镜脚本编写": "text",
    "一键批量去背景": "bg",
}


def convert_xyq(a):
    j = a["json"]
    name = j.get("title") or a["name"]
    kind = XYQ_KIND.get(name)
    if not kind:
        return skip("小云雀", name, "未归类")
    vars_ = {v["key"]: v for v in j.get("variables") or []}
    if any(v["type"] == 3 and v.get("material_type") not in (None, 1) for v in vars_.values()):
        return skip("小云雀", name, "含视频/音频输入")
    wf = WF(f"wf.xyq.{j['template_id'][:8]}", name, cl(j.get("description"))[:200], "", [])
    keymap, imgs = {}, []
    for k, v in vars_.items():
        label = v.get("display_name") or "输入"
        if v["type"] == 3:
            key = wf.slot("image", label, required=bool(v.get("required")) or kind != "video", hint=(v.get("description") or "")[:80])
            keymap[k] = (key, "image")
            imgs.append((key, label))
        elif v["type"] == 2 and v.get("options"):
            opts = v["options"]
            key = wf.slot("choice", label, options=opts, default=v.get("default_option") if v.get("default_option") in opts else opts[0])
            keymap[k] = (key, "text")
        else:
            key = wf.slot("text", label, required=bool(v.get("required")), placeholder=(v.get("placeholder") or "")[:80])
            keymap[k] = (key, "text")
    tpl = cl(j.get("prompt_template"))
    brief = re.sub(r"@\{([0-9a-f\-]+)\}", lambda m: ("{{S:%s}}" % keymap[m.group(1)][0]) if m.group(1) in keymap and keymap[m.group(1)][1] == "text" else "（见参考图）", tpl)
    inputs = [{"ref": f"S:{k}", "label": l} for k, l in imgs]
    if kind == "text":
        n = wf.node("llm", name, brief, inputs=inputs)
        outs = [n]
    elif kind == "bg":
        n = wf.node("image", name, "去除图片背景，保留主体，输出透明背景", inputs=inputs, target="tool.remove-background")
        outs = [n]
    else:
        planner = wf.node(
            "llm",
            "策划与撰写提示词",
            brief
            + "\n\n请据此输出可直接交给"
            + ("视频" if kind == "video" else "图像")
            + "生成模型的完整中文提示词（含画面、镜头、风格、文字要求）。只输出提示词本身，不要解释。",
            inputs=inputs,
            system="你是资深的短视频与视觉创意导演，擅长把需求写成可执行的生成提示词。",
        )
        if kind == "video":
            g = wf.node("video", "生成视频", "{{N:%s}}" % planner, inputs=inputs[:1] if inputs else [], target="video.seedance-2.5", req="画幅 9:16，时长 10 秒")
        else:
            g = wf.node("image", "生成图片", "{{N:%s}}" % planner, inputs=inputs, target="image.gpt")
        outs = [g]
    wf.d["group"] = group_of(name, cl(j.get("description"))[:80])
    wf.d["tags"] = [(j.get("category") or {}).get("category_name", "")] if j.get("category") else []
    return finalize(wf, "小云雀", outs)


# ───────────────────────── Skills ─────────────────────────
SKILL_EXCLUDE = {
    # 依赖客户端/平台环境或代码渲染，纯提示词无法落地
    "客户端创作入口路由", "插件使用指南", "技能创建器", "制作过程拆解", "HTML节拍形变视频", "Skrull创作技能",
    "Skrull Anything创作技能", "3D场景导演", "动态图标创作", "Gemini Argon工作室", "Fish音频实验室",
    "Primordia美术导演", "数字人视频",
    "图像高清修复", "AI 视频比例重构助手", "影视片爆款复刻｜顶级导演方法论与Agent成片", "精品短剧手搓党助手",
    "爆款复刻旅行登机牌换装", "AI导演-剧本诊断改稿",
}
# 需要参考图作为必填输入
SKILL_IMAGE_INPUT = {
    "图片提示词反推-玄黄-Single V1.0", "穿越世界名画Skill", "苹果广告风产品短片", "投影仪电商渲染动画",
    "真人角色七视图人设图", "银龄选角 Casting", "对话戏分镜图生成器",
}
# 输出就是单条可直接投喂的提示词 → 后面接一个生成节点
SKILL_CHAIN = {
    "Banana提示词助手": ("image", "image.nano-banana"),
    "GPT Image 2提示词助手": ("image", "image.gpt"),
    "大师级电影感图片提示词": ("image", "image.nano-banana"),
    "影片级逼真人像提示词": ("image", "image.nano-banana"),
    "Kling提示词助手": ("video", "video.kling-4.0"),
    "MiniMax H3提示词助手": ("video", "video.minimax-h3"),
    "Seedance 2.5提示词助手": ("video", "video.seedance-2.5"),
    "Seedance 2提示词助手": ("video", "video.seedance-2.5"),
}


def skill_id(platform, name):
    return "sk." + ("tn" if platform == "TapNow" else "lt") + "." + hashlib.sha1(name.encode()).hexdigest()[:8]


def clamp(text, n=24000):
    if len(text) <= n:
        return text
    cut = text.rfind("\n", 0, n)
    return text[: cut if cut > n * 0.7 else n].rstrip() + "\n\n（以下内容过长已省略）"


def load_skill(a):
    j = a["json"]
    name = a["name"].strip()
    if name in SKILL_EXCLUDE:
        return skip("skill", name, "依赖外部环境/工具，不适合纯提示词注入")
    if a["platform"] == "TapNow":
        body = cl(j.get("instructions"))
        desc = cl(j.get("description"))
    else:
        files = j.get("local_body_files") or {}
        mains = [k for k in files if k.endswith("SKILL.md")]
        parts = [files[k] for k in mains] + [v for k, v in files.items() if k not in mains]
        body = cl("\n\n".join(parts))
        desc = cl(j.get("description"))
    body = re.sub(r"^---\n.*?\n---\n", "", body, count=1, flags=re.S).strip()
    if len(body) < 300:
        return skip("skill", name, "正文过短")
    if len(body) > 40000:
        return skip("skill", name, "正文过长")
    sid = skill_id(a["platform"], name)
    s = {"id": sid, "name": name, "description": desc[:160], "body": clamp(body)}
    skills.append(s)
    report["converted"]["skill"] += 1
    return s


def skill_workflow(s, a):
    name = s["name"]
    wf = WF(f"wf.{s['id'][3:]}", name, s["description"], "提示词技能", ["skill"])
    needs_img = name in SKILL_IMAGE_INPUT
    inputs = []
    if needs_img:
        k = wf.slot("image", "参考图", required=True)
        inputs.append({"ref": f"S:{k}", "label": "参考图"})
        bk = wf.slot("text", "补充说明", required=False, placeholder="想要的风格、用途、特别要求（可留空）")
    else:
        bk = wf.slot("text", "创作需求", required=True, placeholder=s["description"][:80] or "描述你想要的内容、风格、时长等")
    chain = SKILL_CHAIN.get(name)
    tail = "\n\n只输出最终成果，不要寒暄、自我介绍或步骤说明。" if chain else "\n\n直接输出完整成果，不要反问；信息不足时按最合理的默认假设补全。"
    llm = wf.node("llm", name, "{{S:%s}}%s" % (bk, tail), inputs=inputs, skills=[s["id"]])
    outs = [llm]
    if chain:
        kind, target = chain
        g = wf.node(
            kind,
            "生成图片" if kind == "image" else "生成视频",
            "{{N:%s}}" % llm,
            inputs=inputs if kind == "image" else [],
            target=target,
        )
        outs = [g]
    return finalize(wf, "skill", outs)


# ───────────────────────── 组合工作流：并行注入多个技能 ─────────────────────────
def sid_of(name):
    for s in skills:
        if s["name"] == name:
            return s["id"]
    return None


def composite_drama():
    need = ["爆款级 AI 剧本创作师", "剧本分析真人角色设定图", "剧情短剧分镜提示词", "分镜升镜师", "SD2.5视频提示词助手"]
    ids = [sid_of(n) for n in need]
    if not all(ids):
        return None
    wf = WF("wf.compose.short-drama", "剧情短剧 · 剧本→角色→分镜→成片", "一句话创意 → 爆款剧本；角色设定与分镜脚本并行生成（各自注入专属技能）→ 角色定妆图 → 分段短剧视频。", "短剧影视", ["short-drama", "parallel-skills"])
    idea = wf.slot("text", "剧情创意", required=True, placeholder="例如：闺蜜背叛、霸总复仇、重生逆袭……")
    style = wf.slot("choice", "剧情风格", options=["悬疑反转", "霸总甜宠", "重生复仇", "古装宫斗", "都市职场", "喜剧荒诞"], default="悬疑反转")
    ref = wf.slot("image", "主角参考图", required=True)
    script = wf.node("llm", "撰写剧本", "剧情创意：{{S:%s}}\n剧情风格：{{S:%s}}\n请写出一个 30-45 秒可拍摄的高冲突短剧剧本（含场景、对白、反转）。" % (idea, style), skills=[ids[0]])
    roles = wf.node("llm", "角色设定（并行）", "依据以下剧本，为所有对话角色输出全身立绘的生图提示词（首个为主角，保持与参考图一致）：\n\n{{N:%s}}" % script, skills=[ids[1]], inputs=[{"ref": f"S:{ref}", "label": "主角参考图"}])
    shots = wf.node("llm", "分镜脚本（并行）", "依据以下剧本，写出 3 个镜头的短剧分镜视频提示词，镜头语言专业、动作与对白清晰：\n\n{{N:%s}}" % script, skills=[ids[2], ids[3]])
    vprompt = wf.node("llm", "整合视频提示词", "把下面的分镜整合为一条可直接交给视频模型的最终提示词：\n\n{{N:%s}}\n\n只输出提示词。" % shots, skills=[ids[4]])
    look = wf.node("image", "角色定妆图", "{{N:%s}}" % roles, inputs=[{"ref": f"S:{ref}", "label": "主角参考图"}], target="image.nano-banana", req="画幅 9:16，人物形象与参考图一致")
    video = wf.node("video", "短剧成片", "{{N:%s}}" % vprompt, inputs=[{"ref": f"N:{look}", "label": "首帧/角色参考"}], target="video.seedance-2.5", req="画幅 9:16，时长 15 秒，生成同步音效")
    return finalize(wf, "compose", [video, look])


def composite_tvc():
    need = ["广告TVC成片skill", "分镜升镜师", "SD2.5视频提示词助手"]
    ids = [sid_of(n) for n in need]
    if not all(ids):
        return None
    wf = WF("wf.compose.tvc", "广告 TVC · 脚本→故事板→成片", "产品图 + 卖点 → 广告脚本与镜头设计并行 → 故事板关键帧 → 广告成片。", "电商营销", ["tvc", "parallel-skills"])
    prod = wf.slot("image", "产品图", required=True)
    pts = wf.slot("text", "卖点与调性", required=True, placeholder="品牌/产品名、核心卖点、想要的广告调性")
    script = wf.node("llm", "广告脚本", "产品卖点与调性：{{S:%s}}\n请据产品图写出 15 秒广告脚本（逐镜头：画面、旁白、字幕）。" % pts, skills=[ids[0]], inputs=[{"ref": f"S:{prod}", "label": "产品图"}])
    cam = wf.node("llm", "镜头设计（并行）", "为下面的广告脚本设计专业镜头语言（景别、机位、运镜、转场）：\n\n{{N:%s}}" % script, skills=[ids[1]])
    vp = wf.node("llm", "视频提示词（并行）", "把下面的广告脚本改写为视频模型提示词，时间轴清晰：\n\n{{N:%s}}\n\n只输出提示词。" % script, skills=[ids[2]])
    board = wf.node("image", "故事板关键帧", "依据以下镜头设计，生成 6 格广告故事板，产品外观与产品图严格一致：\n{{N:%s}}" % cam, inputs=[{"ref": f"S:{prod}", "label": "产品图"}], target="image.gpt", req="画幅 16:9")
    video = wf.node("video", "广告成片", "{{N:%s}}\n\n镜头参考：{{N:%s}}" % (vp, cam), inputs=[{"ref": f"S:{prod}", "label": "产品图"}], target="video.seedance-2.5", req="画幅 16:9，时长 15 秒，生成同步音效")
    return finalize(wf, "compose", [video, board])


# ───────────────────────── 主流程 ─────────────────────────
def run(items, fn, source):
    for a in items:
        try:
            r = fn(a)
        except Exception as e:  # noqa: BLE001
            skip(source, a["name"], f"异常 {type(e).__name__}: {e}")
            continue
        if r:
            workflows.append(r)
            report["converted"][source] += 1
        elif r is None and not any(a["name"] in v for k, v in report["skipped"].items() if k.startswith(source)):
            skip(source, a["name"], "结构无法落地")


def pick(p, c):
    return [a for a in data if a["platform"] == p and a["category"] == c]


run(pick("TapNow", "workflow") + pick("TapNow", "generation_template"), convert_tapnow, "TapNow")
run(pick("BytePlus", "workflow") + pick("BytePlus", "generation_template"), convert_byteplus, "BytePlus")
run(pick("Lovart", "generation_template"), convert_lovart, "Lovart")
run(pick("小云雀", "generation_template"), convert_xyq, "小云雀")

sk_items = pick("TapNow", "agent_skill") + pick("LibTV", "agent_skill")
for a in sk_items:
    s = load_skill(a)
    if s:
        w = skill_workflow(s, a)
        if w:
            workflows.append(w)
            report["converted"]["技能工作流"] += 1
for c in (composite_drama(), composite_tvc()):
    if c:
        workflows.append(c)
        report["converted"]["组合工作流"] += 1


# ───────────────────────── 示例文案适配 ─────────────────────────
def adapt_storyboard_master(w):
    """
    「分镜大师」原画布以一辆越野车的广告做演示：场景图/运镜节点里写死了车的文案，没有做成变量。
    本意是「脚本师根据产品图写 5 个分镜 → 每个分镜出首帧 → 机位变换 → 首尾帧运镜」，这里按本意改造：
      - 脚本节点要求按「镜头1…镜头5」分段，再各拆出一个并行的「提取镜头N」节点
      - 场景N 的提示词 = 第 N 个镜头 + 产品图，主体换成用户的产品
      - 机位调整/运镜节点去掉写死的车，只保留镜头类型与动作
    """
    nodes = w["nodes"]
    script = next((n for n in nodes if n["title"] == "脚本分镜设计"), None)
    if not script:
        return
    script["prompt"] += "\n\n请输出 5 个镜头，严格以「镜头1」「镜头2」…「镜头5」分段，每段包含：画面描述、景别/拍摄角度。"
    sid = script["id"]
    out, extract = [], {}
    maxid = max(int(n["id"][1:]) for n in nodes)
    for n in nodes:
        out.append(n)
        if n is script:
            for k in range(1, 6):
                maxid += 1
                e = {"id": f"n{maxid}", "kind": "llm", "title": f"提取镜头{k}",
                     "prompt": f"从下面的分镜脚本中，原样提取「镜头{k}」的完整内容（画面描述、景别/拍摄角度），只输出该镜头，不要其他文字。\n\n{{{{N:{sid}}}}}"}
                extract[k] = e["id"]
                out.append(e)
    subj = re.compile(r"汽车|车辆|车身|车头|车轮|轮胎|机器车|越野车")
    for n in nodes:
        if n is script or n["kind"] == "llm":
            continue
        m = re.fullmatch(r"场景(\d)", n["title"])
        if m and int(m.group(1)) in extract:
            k = int(m.group(1))
            if not any(i["ref"].startswith("S:") for i in n.get("inputs", [])):
                n["inputs"] = list(n.get("inputs", [])) + list(script.get("inputs", []))
            n["prompt"] = "{{N:%s}}\n\n以参考图中的产品为主体，严格保持产品外观一致，生成该镜头的首帧画面。" % extract[k]
            continue
        txt = n["prompt"]
        if n["kind"] == "image":
            txt = txt.replace("机器车", "产品")
            txt = re.sub(r"车头的特写", "产品主体的特写", txt)
            txt = re.sub(r"轮胎的特写", "产品局部细节的特写", txt)
            txt = subj.sub("产品", txt).replace("产品往远处行驶的镜头", "产品远离镜头的画面").replace("产品从远处行驶过来的镜头", "产品从远处靠近镜头的画面")
            txt = txt.replace("产品产品", "产品").replace("产品行驶前的样子", "产品出现前的样子").replace("没有产品行驶过的样子", "没有产品经过的样子")
            n["prompt"] = txt
        elif n["kind"] == "video":
            head = re.split(r"[，。\n]", txt, maxsplit=1)[0] if txt.strip() else ""
            if not head or head.startswith("根据以下内容") or subj.search(head):
                head = n["title"].split("-")[-1] if "-" in n["title"] else "镜头运动"
            n["prompt"] = f"{head}，产品保持外观一致，动作自然流畅，与首尾帧衔接"
    w["nodes"] = out


def scan_demo_text(w):
    """扫描：生成节点自带大段写死文案、又没有任何文本上游，且工作流里有分镜/脚本 LLM —— 可能是没清理的示例文案。"""
    has_script = any(n["kind"] == "llm" and re.search("脚本|分镜", n["title"] + n["prompt"][:80]) for n in w["nodes"])
    if not has_script:
        return []
    bad = []
    for n in w["nodes"]:
        if n["kind"] in ("image", "video") and len(n["prompt"]) > 40 and "{{N:" not in n["prompt"] and "{{S:" not in n["prompt"]:
            bad.append(n["title"])
    return bad

for w in workflows:
    if w["name"] == "分镜大师":
        adapt_storyboard_master(w)
    sus = scan_demo_text(w)
    if sus:
        report["skipped"]["待人工核对:疑似示例文案"].append(w["name"] + "(" + "、".join(sus[:4]) + ")")

# 去重：同名且节点提示词一致
seen, uniq = set(), []
for w in workflows:
    sig = hashlib.sha1((w["name"] + json.dumps([n["prompt"] for n in w["nodes"]], ensure_ascii=False)).encode()).hexdigest()
    if sig in seen:
        report["skipped"]["去重:重复模板"].append(w["name"])
        continue
    seen.add(sig)
    uniq.append(w)
# 人工/代理审查后的修正（scripts/overrides.json，id → 完整 IR）：清掉原画布残留的演示文案，按模板本意改成由用户输入决定。
# 名称/简介仍以翻译表为准。
try:
    ovr = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "overrides.json")))
except FileNotFoundError:
    ovr = {}
for i, w in enumerate(uniq):
    o = ovr.get(w["id"])
    if o:
        o = dict(o)
        o["name"], o["summary"] = w["name"], w["summary"]
        uniq[i] = o

# 英文模板的中文名称/简介（scripts/translations.json，id → {name, summary}）
try:
    import os

    tr = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "translations.json")))
except FileNotFoundError:
    tr = {}
for w in uniq:
    t = tr.get(w["id"])
    if t:
        w["name"], w["summary"] = t["name"], t["summary"]
    else:
        # 简介统一成一行短句：去掉 [应用场景] 之类标记
        w["summary"] = re.sub(r"\s+", " ", re.sub(r"\[[^\]]{1,10}\]", " ", w["summary"])).strip()[:120]
ids = Counter(w["id"] for w in uniq)
for w in uniq:
    if ids[w["id"]] > 1:
        w["id"] += "." + hashlib.sha1(w["name"].encode()).hexdigest()[:4]

json.dump(uniq, open(f"{OUT}/imported-templates.json", "w"), ensure_ascii=False, separators=(",", ":"))
json.dump(skills, open(f"{OUT}/skills.json", "w"), ensure_ascii=False, separators=(",", ":"))
rep = {"converted": dict(report["converted"]), "total": len(uniq), "skipped": {k: v for k, v in report["skipped"].items()}}
json.dump(rep, open(f"{OUT}/report.json", "w"), ensure_ascii=False, indent=1)
print("total", len(uniq), dict(report["converted"]))
for k, v in report["skipped"].items():
    print("SKIP", k, len(v), v[:3])
