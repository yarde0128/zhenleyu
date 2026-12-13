import { readFileSync, writeFileSync } from 'node:fs'
const read = (file) => readFileSync('dist/' + file, 'utf8')
let html = read('index.html')
const inline = (str) =>
  str.replace(/\/assets\/([\w.-]+\.(?:svg|woff|webp))/g, (_, file) => {
    const type = file.endsWith('.woff')
      ? 'font/woff'
      : file.endsWith('.svg')
        ? 'image/svg+xml'
        : 'image/webp'
    return 'data:' + type + ';base64,' + readFileSync('dist/assets/' + file).toString('base64')
  })
html = inline(html).replace(
  /<script [^>]*src="\/([^"]+)"[^>]*><\/script>/,
  (_, path) =>
    '<script type="module">' + inline(read(path)).replaceAll('</script>', '<\\/script>') + '</script>',
)
html = html.replace(
  /<link [^>]*href="\/([^"]+\.css)"[^>]*>/,
  (_, path) => '<style>' + inline(read(path)) + '</style>',
)
writeFileSync(
  'ZhenYeLu-v3.html',
  html + '\n<!-- Ma Shan Zheng\n' + readFileSync('OFL.txt', 'utf8') + '\n-->',
)
