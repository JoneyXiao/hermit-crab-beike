# 寄居蟹·贝壳

一只会自己在立体沙滩上生活的页面宠物。纯静态文件，可直接放到 GitHub Pages 的项目子路径下，例如 `https://joneyxiao.github.io/<repo>/`。

## 本地打开

用任意静态服务器打开本目录即可，例如：

```bash
python3 -m http.server 8080
```

然后访问 `http://localhost:8080/`。不要用 `file://` 直接打开，因为页面使用了 ES 模块。

## 放到 GitHub Pages

1. 把本仓库推到 GitHub。
2. 在仓库 Settings → Pages 里，把来源设为默认分支的根目录。
3. 页面里的脚本、样式、音乐和 three.js 都使用相对路径，因此项目站点子路径也可以正常加载。

three.js 已放在 `vendor/three/`，不依赖 CDN。

## 操作

- 贝壳会自己散步、吃饭、喝水、玩耍、做任务、回家休息，并主动说话。
- 饱食、水分、精力、心情会随时间和行动变化，状态保存在浏览器的 localStorage 中。
- 可用按钮喂食、倒水、布置任务、一起玩、摸摸它、叫它回家。
- 点沙滩可以叫它过去，点它可以摸摸头。
- 右上角按钮可开关背景音乐。

背景音乐：Carefree，Kevin MacLeod（incompetech.com），CC BY 4.0。

three.js 使用 MIT 许可证，见 `vendor/three/LICENSE`。
