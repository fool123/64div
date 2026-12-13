# 周易六十四卦 · 铜钱取爻占卜（网页端）

提取自 Unity 工程的周易铜钱取爻与变爻解卦网页小程序，纯静态零依赖，支持多用户独立占卜记录保存。

## 功能特点

- **铜钱取爻**：支持「逐爻摇钱（6 次 3 枚铜钱动画）」与「一键起卦」两种模式
- **完整变爻解读**：覆盖 0–6 变爻规则，展示本卦、之卦、变爻标注、卦辞/爻辞与大象/小象
- **多用户占卜记录**：基于 `localStorage` 按用户档案隔离存储，支持切换/新建/改名用户、检索筛选、事后应验批注及 JSON 导出/导入备份
- **卷面主题与调校**：宣纸日间 / 玄墨夜间双主题，支持字号与掷钱节奏调节

## 本地运行与测试

直接双击打开 `index.html` 即可使用；运行核心逻辑测试：

```bash
node tests/engine.test.js
node tests/storage.test.js
```

## 上线部署（GitHub Pages + Cloudflare Pages）

1. **GitHub Pages**：推送至 GitHub 仓库后，在仓库 `Settings → Pages → Build and deployment` 选择 `GitHub Actions`，自动发布至 `https://<用户名>.github.io/<仓库名>/`。
2. **Cloudflare Pages**：登录 Cloudflare Dashboard → `Workers & Pages` → `Create` → `Pages` → `Connect to Git`，选择本仓库，**Framework preset 选 `None`，Build command 留空，Build output directory 填 `/`**，即可获得免费 HTTPS 域名 `https://<项目名>.pages.dev`。
3. **绑定低价自定义域名**：在 Cloudflare Pages 项目页 → `Custom domains` 输入自己购买的域名（如 `.top` / `.xyz` / `.site`），按提示添加 CNAME 记录即可生效，自动签发 HTTPS 证书。
