# 第三方许可与归属

本页面内嵌了以下第三方作品或数据。页面本身仅用于展示元素数据；下列许可声明随页面文件一同提供。

## 发射光谱条带

- 数据集：[komed3/periodic-table](https://github.com/komed3/periodic-table) — `_db/spectrum.json`
- 许可：MIT License
- Copyright © 2023–2026 Paul Köhler

```
MIT License

Copyright (c) 2023-2026 Paul Köhler

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

页面中 96 种元素的可见光发射光谱条带（`emissionSpectrum`）取自该数据集，并在页面中作为发射光谱字段展示；At、Fr、Ra，以及 Fm 及以后元素在该数据集中没有条带，因此显示为 —。

为便于显示与另存，原始 1024×1 条带固定保留完整波长范围、去除暗背景后转换为 1024×128 透明 PNG，仅保留亮线部分，并将谱线向左右各加粗约 3 像素；页面中用黑色底衬展示，另存文件为透明背景矩形 PNG。该处理仅改变展示形式，不改变原始数据归属与 MIT 许可。

## 思源黑体

- 字体：Source Han Sans / Noto Sans CJK（思源黑体）
- 许可：SIL Open Font License 1.1，完整文本见 [fonts/OFL.txt](fonts/OFL.txt)。
- 页面仅内嵌用于界面与导出的字符子集（`fonts/SourceHanSansSC-subset.woff2`）；`pdf-font.js` 为由同一字体生成的 400 / 700 静态 TrueType 子集及字符/宽度映射，仅用于把文本嵌入导出的 PDF。PDF 中文本可选中、复制；嵌入方式不改变字体的 OFL 许可与归属。

## 其他数据来源

元素性质数据来自 IUPAC/CIAAW、PubChem、CRC Handbook、NIST、mendeleev 等公开来源；具体字段对应关系与口径见 [README.md](README.md) 的“数据来源与口径”。这些数据仅用于事实性展示，不改变其原始归属。
