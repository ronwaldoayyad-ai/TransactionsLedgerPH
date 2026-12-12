// Dedicated Cloud Run entrypoint; never starts a background notification loop.
const path=require('node:path');
const getRuntime=require('./vercel-runtime.cjs');
const runtime=getRuntime();
const server=require('./app-server.cjs')({service:runtime.service,origin:runtime.origin,dist:path.resolve(__dirname,'../dist'),getRuntime});
const port=Number(process.env.PORT||8080);
if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid PORT');
server.listen(port,'0.0.0.0');
process.once('SIGTERM',()=>{server.close(()=>{runtime.service.db.end().finally(()=>process.exit(0));});setTimeout(()=>process.exit(1),8500).unref();});
