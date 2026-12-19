import path from 'node:path'
import fs from 'node:fs'
import {summarizeRead} from './readResult'
function read(address:number,size:number){
  if(address<65536||address+size>0x100000000)throw Error('返回指针无效')
  return Buffer.from(new Uint8Array(k.view(BigInt(address),size)))
}
const k:typeof import('koffi')=require(path.resolve('ffi/node_modules/koffi'))
const manager=path.join(process.env.SystemRoot!,'System32','msxfs.dll')
const signatures={
  WFSStartUp:'uint32_t, void *',
  WFSOpen:'str, void *, str, uint32_t, uint32_t, uint32_t, void *, void *, void *',
  WFSExecute:'uint16_t, uint32_t, void *, uint32_t, void *',
  WFSGetInfo:'uint16_t, uint32_t, void *, uint32_t, void *',
  WFSFreeResult:'void *', WFSClose:'uint16_t', WFSCleanUp:''
}
type Api=Record<keyof typeof signatures,(...args:any[])=>number>
function check(stage:string,code:number){
  if(code!==0)throw Error(stage+' HRESULT='+code)
}
export function query(api:Api,name:string,category:number,operation='status',id=-1){
  const reading=operation==='read'
  if(reading&&![0,1,2].includes(id))throw Error('不支持读取')
  if(operation==='caps')category++
  const version=Buffer.alloc(520),service=Buffer.alloc(520),spi=Buffer.alloc(520)
  const handle=Buffer.alloc(2),result=Buffer.alloc(4)
  const range=0x00031e03 // 3.00 through 3.30 (major in low byte)
  check('WFSStartUp',api.WFSStartUp(range,version))
  try{
    check('WFSOpen '+name,api.WFSOpen(name,null,'I64PConsole',0,5000,range,service,spi,handle))
    const h=handle.readUInt16LE()
    try{
      const input=Buffer.alloc(4)
      if(id===0||id===1)input.writeUInt16LE(id===0?1:8)
      const command=id===2?1501:207
      const hr=reading?api.WFSExecute(h,command,input,15000,result):api.WFSGetInfo(h,category,null,5000,result)
      const ptr=result.readUInt32LE()
      try{
        check(reading?'WFSExecute':'WFSGetInfo',hr)
        if(!ptr)throw Error('WFSRESULT 为空')
        // XFSAPI.H pack(1), 32-bit: REQUESTID + HSERVICE + SYSTEMTIME
        const raw=Buffer.from(k.view(BigInt(ptr),34))
        check('WFSRESULT',raw.readInt32LE(22))
        const payload=raw.readUInt32LE(30)
        if(!payload)throw Error('STATUS 为空')
        if(reading)return {name,command,...summarizeRead(id,payload,read)}
        const code=read(payload,2).readUInt16LE()
        const caps=operation==='caps'
        const sensorInfo:Record<string,number[]>={}
        if(id===4){
          const ports=read(payload+(caps?4:2),64)
          sensorInfo[caps?'sensorCapabilities':'sensorStates']=Array.from({length:32},(_,i)=>ports.readUInt16LE(2*i))
        }
        if(caps)return {name,category,deviceClass:code,...sensorInfo,version:service[0]+'.'+service[1]}
        const states=['在线','离线','关机','未连接','硬件错误','用户操作错误','忙']
        return {name,category,code,...sensorInfo,status:states[code]??'未知状态',version:service[0]+'.'+service[1]}
      }finally{if(ptr)check('WFSFreeResult',api.WFSFreeResult(BigInt(ptr)))}
    }finally{check('WFSClose',api.WFSClose(h))}
  }finally{check('WFSCleanUp',api.WFSCleanUp())}
}
function main(){
  if(process.arch!=='ia32'||k.sizeof('void *')!==4)throw Error('需要 x86 进程')
  const pid=k.load('kernel32.dll').func('uint32_t __stdcall GetCurrentProcessId()')()
  if(pid!==process.pid)throw Error('FFI 自检失败')
  const [name,category,operation,id]=process.argv.slice(2)
  if(!fs.existsSync(manager)){
    if(name)throw Error('未找到 32 位 MSXFS.dll')
    return 'x86 FFI 正常，系统目录未找到 32 位 MSXFS.dll'
  }
  const lib=k.load(manager)
  const api={} as Api
  for(const key of Object.keys(signatures) as (keyof Api)[]){
    api[key]=lib.func('int32_t __stdcall '+key+'('+signatures[key]+')')
  }
  if(!name)return 'x86 FFI 正常，MSXFS.dll 七个接口已加载'
  return query(api,name,Number(category),operation,Number(id))
}
if(require.main===module){
  try{console.log(JSON.stringify({value:main()}))}
  catch(e){console.log(JSON.stringify({error:String(e)}))}
}

