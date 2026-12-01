const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const port=Number(process.env.MHO_PORT)||4173;
const routes={"/":"index.html","/index.html":"index.html","/simulator.html":"simulator.html","/esou-theory.html":"esou-theory.html","/checklist.html":"checklist.html","/vendor/ocr-bundle.js":"vendor/ocr-bundle.js"};
const server=http.createServer((req,res)=>{const p=new URL(req.url,'http://localhost').pathname;if(p==='/favicon.ico'){res.writeHead(204);return res.end()}if(!Object.hasOwn(routes,p)){res.writeHead(404);return res.end('Not found')}const file=routes[p];res.writeHead(200,{'Content-Type':file.endsWith('.js')?'text/javascript; charset=utf-8':'text/html; charset=utf-8','Cache-Control':'no-store'});const stream=fs.createReadStream(path.join(__dirname,file));stream.on('error',()=>res.destroy());stream.pipe(res)});
server.on('error',e=>{console.error(e.code==='EADDRINUSE'?`Port ${port} is already in use. Open http://127.0.0.1:${port} or set MHO_PORT.`:e.message);process.exit(1)});
server.listen(port,'127.0.0.1',()=>console.log(`MHO Field Notes: http://127.0.0.1:${port}`));
