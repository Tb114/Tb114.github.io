# 部署到 GitHub Pages 与 Netlify

本站是**纯静态页面**：没有构建步骤、没有后端、没有 npm 依赖。把文件放到任意静态托管即可。所有资源路径都是相对路径，因此放在站点根目录或子目录都能正常加载。

## 需要上传的文件

应用本体：

- `index.html`
- `styles.css`
- `app.js`
- `export.js`
- `fields.js`
- `elements.js`
- `pdf-font.js`
- `fonts/SourceHanSansSC-subset.woff2`
- `fonts/OFL.txt`

建议一并上传的说明/许可文件：`README.md`、`THIRD-PARTY.md`、`DEPLOY.md`。

部署配置（独立仓库时有用）：

- `.nojekyll`：告诉 GitHub Pages 不要用 Jekyll 处理，避免下划线文件被忽略。
- `netlify.toml`：声明无构建、发布根目录。
- `.gitignore`：忽略 `.tmp/`、临时 PDF 字体等。

**不要上传** `.tmp/`（测试输出）和 `fonts/_pdf-*.ttf`（生成 PDF 字体时的临时文件）。它们已在 `.gitignore` 中忽略。

## 先选一种放置方式

### 方式 A：独立仓库（推荐，最省事）

把这个目录做成独立仓库，例如 `periodic-table`：

- GitHub Pages：`https://<你的用户名>.github.io/periodic-table/`
- Netlify：`https://<你的站点名>.netlify.app/`

同一个仓库可以同时给 GitHub Pages 和 Netlify 使用，一次推送两边更新。

### 方式 B：放进现有个人网站

如果你已经有 `username.github.io` 或 Netlify 个人站，建议不要把本应用直接覆盖到站点根目录的 `index.html`，而是复制到子目录：

```text
你的网站仓库/
  index.html            ← 你原有的首页
  ...原有文件
  periodic-table/       ← 新建这个文件夹
    index.html          ← 本应用
    styles.css
    app.js
    ...
```

访问地址则是：

- GitHub Pages：`https://<用户名>.github.io/periodic-table/`（若网站仓库是 `username.github.io`）
- 或 `https://<用户名>.github.io/<网站仓库名>/periodic-table/`
- Netlify：`https://<你的站点>.netlify.app/periodic-table/`

如果整个个人站就是这一个应用，直接把本目录放在仓库根目录即可。

> `netlify.toml` 和 `.nojekyll` 只对**仓库根目录**生效。复制到子目录时，把 `.nojekyll` 放在网站仓库根目录即可（可选）；`netlify.toml` 可不复制。子目录方式不需要额外改写任何路径。

---

## 方案 A：独立仓库 + 两种托管

### 1. 先在 GitHub 建空仓库

在 GitHub 新建一个仓库，例如 `periodic-table`。**不要**勾选 “Add a README / .gitignore / license”（避免推送时冲突）。

### 2. 在本目录初始化并推送

在 PowerShell 中进入本项目目录：

```powershell
cd C:\Users\HP\Documents\Cpp\Period_table

git init
git add .
git commit -m "Add periodic table site"
git branch -M main
git remote add origin https://github.com/<你的用户名>/periodic-table.git
git push -u origin main
```

如果本机还没配置 Git 身份，先执行一次：

```powershell
git config --global user.name "你的名字"
git config --global user.email "你的邮箱"
```

如果不想用命令行，也可以在 GitHub 网页新建仓库后用 “uploading an existing file” 上传这些文件；但请保留 `fonts/` 目录和 `pdf-font.js`，并确保 `index.html` 在仓库根目录。

### 3. 开启 GitHub Pages

1. 打开仓库 **Settings → Pages**。
2. **Build and deployment → Source** 选择 **Deploy from a branch**。
3. **Branch** 选择 `main`，目录选择 **`/ (root)`**，点击 **Save**。
4. 等待 1–3 分钟，页面顶部会出现站点地址：
   `https://<你的用户名>.github.io/periodic-table/`

仓库根目录有 `.nojekyll`，所以 GitHub Pages 会直接按静态文件发布。

### 4. 连接 Netlify

1. 登录 Netlify，点击 **Add new site → Import an existing project**。
2. 选择 **Deploy with GitHub**，授权并选中刚创建的 `periodic-table` 仓库。
3. 配置：
   - **Branch**：`main`
   - **Build command**：留空
   - **Publish directory**：`.`（仓库根目录）
4. 点击 **Deploy site**。首次部署完成后会得到 `https://<随机名称>.netlify.app`。
5. 到 **Site configuration → General → Site details → Change site name** 改成你想要的名字。

因为仓库里有 `netlify.toml`，Netlify 也会读取 `publish = "."`；即使界面里的 Publish directory 留空，通常也会自动使用根目录。

以后每次 `git push` 到 `main`，Netlify 和 GitHub Pages 都会自动更新。

### 5. 不想用 Git 时：Netlify 拖拽部署

如果只是想快速上线、不在意自动更新：

1. Netlify 控制台 → **Sites → Add new site → Deploy manually**。
2. 把本目录（确认 `index.html` 在文件夹根层，且包含 `fonts/` 和 `pdf-font.js`）拖到上传区，或上传压缩后的 zip。
3. 部署完成后修改站点名；以后更新需要重新拖拽部署。

> 拖拽方式不包含 `.git` 等本地文件；请确认没有把 `.tmp/` 一起拖进去。

---

## 方案 B：放进现有个人网站

### GitHub Pages 个人站

```powershell
# 假设你已克隆自己的网站仓库
cd <你的网站仓库>
mkdir periodic-table
# 把本项目的 index.html、styles.css、app.js、export.js、fields.js、
# elements.js、pdf-font.js、fonts/ 复制到 periodic-table/ 下
git add periodic-table
git commit -m "Add periodic table page"
git push
```

- 若是 `username.github.io` 仓库：访问 `https://<用户名>.github.io/periodic-table/`
- 若是普通项目仓库：访问 `https://<用户名>.github.io/<仓库名>/periodic-table/`
- 原有首页不会被覆盖；在个人站里加一个链接指向 `/periodic-table/` 即可。
- 如果站点由 Jekyll 生成，`.nojekyll` 放在网站仓库根目录可避免处理下划线文件；本应用文件名没有下划线，通常不加也没问题。
- 如果个人站使用 **Hugo / Astro / Vite / Next 等构建工具**，不要直接把 `periodic-table/` 放到仓库根目录等它自动发布；应放进该工具的静态资源目录（例如 Hugo 的 `static/`、Astro/Vite 的 `public/`），或确认 Netlify 的 **Publish directory** 会包含这个目录，再重新构建。纯静态站和 Jekyll 站则可直接放在仓库目录下。

### 现有 Netlify 个人站

- 如果 Netlify 站点已连接 GitHub 仓库：按上面方式把 `periodic-table/` 提交到仓库，Netlify 会自动部署；访问 `https://<站点>/periodic-table/`。
- 如果现有 Netlify 站点是手动拖拽的：把**整个网站根目录**（包含原有文件 + `periodic-table/`）重新拖到该站点的 **Deploys** 区域；不能只拖 `periodic-table/`，除非你希望它成为站点根。
- 子目录方式不需要改任何相对路径；`netlify.toml` 只放在整个网站仓库根目录才有效。

---

## 自定义域名与 HTTPS

- **Netlify**：Site configuration → Domain management → Add a domain；按提示配置 DNS（CNAME 或 Netlify DNS），HTTPS 会自动签发。
- **GitHub Pages**：Settings → Pages → Custom domain；填写域名并配置 DNS；随后勾选 **Enforce HTTPS**。
- 同一个域名不要同时指向 Netlify 和 GitHub Pages。可以：
  - 主域名给其中一个，另一个用一个子域名（如 `pt.example.com`）；或
  - 只对外使用其中一个，另一个作为备用地址。
- 使用自定义域名后，子目录地址仍然是 `https://你的域名/periodic-table/`。

## 上线后检查

打开部署地址（建议强制刷新一次），确认：

- [ ] 页面标题、H 样例、周期表正常显示；
- [ ] 页面字体为思源黑体（不是系统默认宋体/雅黑）；
- [ ] `https://.../fonts/SourceHanSansSC-subset.woff2` 和 `https://.../pdf-font.js` 可直接访问；
- [ ] 详情中的“另存光谱图”可下载；
- [ ] 导出 PNG、PDF 可下载；PDF 能选中文本；
- [ ] 移动端竖屏缩放、旋转按钮正常；
- [ ] 浏览器控制台没有 404。

如果出现 404：

1. 检查 `index.html` 是否在访问路径对应的根目录；
2. 检查 `fonts/` 和 `pdf-font.js` 是否一起上传；
3. Linux/GitHub Pages 区分大小写，文件名保持小写；
4. GitHub Pages 首次部署需要等 1–3 分钟；Netlify 重新部署可在 Deploys 里查看日志。

## 体积与限制

- 本项目全部文件约 1.3 MB（最大文件是 `pdf-font.js`，约 520 KB），远低于 GitHub 的 100 MB 单文件限制和 Pages 的 1 GB 站点限制，不需要 Git LFS。
- GitHub Pages 免费账户的仓库需为公开仓库（或使用付费方案）；Netlify 可连接私有仓库，免费额度足够这个静态站。
- 全部功能在浏览器端完成；PDF 下载、光谱另存、localStorage 记忆都不依赖后端。
