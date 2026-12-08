# AIGC Studio

零后端、纯前端开源 AIGC 工作台，面向 `@miragari/async-exec`、`@miragari/aigc-capabilities`、`@miragari/aigc-router`、`@miragari/aigc-workflow`。

## 技术栈

- Vite (SWC) + React 19 + TypeScript (strict)
- Tailwind CSS v4 + 白盒 UI 组件 (`src/components/ui`) + Lucide React + Motion
- Zustand + Bun + Biome

## 本地开发

```bash
bun install
bun run dev
# http://127.0.0.1:4310
```

## 质检与构建

```bash
bun run check
bun run build
```

## SDK 接入位

所有执行、路由、编排与密钥持久化逻辑均收敛于 [`src/lib/studio-bridge.ts`](./src/lib/studio-bridge.ts) 的 `StudioBridge` 接口，后续直接替换为真实四包实现即可。
