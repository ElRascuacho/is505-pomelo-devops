import {copyFileSync, mkdirSync} from 'node:fs'
mkdirSync('dist', {recursive: true})
for(const file of ["index.html", "LICENSE", "dashboard.js", "dashboard.css", "store.js", "summary.js", "timer.html"]) copyFileSync(file,'dist/'+file)
