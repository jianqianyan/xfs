import path from 'node:path'
import fs from 'node:fs'
const k:typeof import('koffi')=require(path.resolve('ffi/node_modules/koffi'))
const manager=path.join(process.env.SystemRoot!,'System32','msxfs.dll')
const signatures={
  WFSStartUp:'uint32_t, void *',
  WFSOpen:'str, void *, str, uint32_t, uint32_t, uint32_t, void *, void *, void *',
  WFSGetInfo:'uint16_t, uint32_t, void *, uint32_t, void *',
  WFSFreeResult:'void *', WFSClose:'uint16_t', WFSCleanUp:''
}
type Api=Record<keyof typeof signatures,(...args:any[])=>number>
function check(stage:string,code:number){
  if(code!==0)throw Error(stage+' HRESULT='+code)
}
export function query(api:Api,name:string,category:number){
  const version=Buffer.alloc(520),service=Buffer.alloc(520),spi=Buffer.alloc(520)
  const handle=Buffer.alloc(2),result=Buffer.alloc(4)
  const range=0x00031e03 // 3.00 through 3.30 (major in low byte)
  check('WFSStartUp',api.WFSStartUp(range,version))
  try{
    check('WFSOpen '+name,api.WFSOpen(name,null,'I64PConsole',0,5000,range,service,spi,handle))
    const h=handle.readUInt16LE()
    try{
      const hr=api.WFSGetInfo(h,category,null,5000,result)
      const ptr=result.readUInt32LE()
      try{
        check('WFSGetInfo',hr)
        if(!ptr)throw Error('WFSRESULT 为空')
        // XFSAPI.H pack(1), 32-bit: REQUESTID + HSERVICE + SYSTEMTIME
        const raw=Buffer.from(k.view(BigInt(ptr),34))
        check('WFSRESULT',raw.readInt32LE(22))
        const payload=raw.readUInt32LE(30)
        if(!payload)throw Error('STATUS 为空')
        const code=k.decode(BigInt(payload),'uint16_t')
        const states=['在线','离线','关机','未连接','硬件错误','用户操作错误','忙']
        return {name,category,code,status:states[code]??'未知状态',version:service[0]+'.'+service[1]}
      }finally{if(ptr)check('WFSFreeResult',api.WFSFreeResult(BigInt(ptr)))}
    }finally{check('WFSClose',api.WFSClose(h))}
  }finally{check('WFSCleanUp',api.WFSCleanUp())}
}
function main(){
  if(process.arch!=='ia32'||k.sizeof('void *')!==4)throw Error('需要 x86 进程')
  const pid=k.load('kernel32.dll').func('uint32_t __stdcall GetCurrentProcessId()')()
  if(pid!==process.pid)throw Error('FFI 自检失败')
  const [name,category]=process.argv.slice(2)
  if(!fs.existsSync(manager)){
    if(name)throw Error('未找到 32 位 MSXFS.dll')
    return 'x86 FFI 正常，系统目录未找到 32 位 MSXFS.dll'
  }
  const lib=k.load(manager)
  const api={} as Api
  for(const key of Object.keys(signatures) as (keyof Api)[]){
    api[key]=lib.func('int32_t __stdcall '+key+'('+signatures[key]+')')
  }
  if(!name)return 'x86 FFI 正常，MSXFS.dll 六个接口已加载'
  return query(api,name,Number(category))
}
if(require.main===module){
  try{console.log(JSON.stringify({value:main()}))}
  catch(e){console.log(JSON.stringify({error:String(e)}))}
}

