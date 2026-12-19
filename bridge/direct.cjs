// Run one DLL per process so a failing vendor initializer cannot take down Electron.
const path=require('node:path')
const fs=require('node:fs')
const {createHash}=require('node:crypto')
const k=require('./ffi/node_modules/koffi')
const targets={
  GrgSp_PhyIdcCRTRF:['poCheckInstance','poCreateInstance'],
  BarcodeScannerDev:['hOpenLogicDevice','iGetVersion','iGetStatus','iScan','vCloseLogicDevice'],
  RFIDCDev:['hOpenLogicDevice','iGetVersionInfo','iGetDevStatus','vCloseLogicDevice'],
  SysPrinterDev:['iCreateInstance','iGetDllVersion','iGetPrinterStatus','iEnumPrinter','vDestroyInstance'],
  IOSignalCtrBoardDev:['hOpenLogicDevice','iGetVersion','iGetIODevStatus','vCloseLigicDevice']
}
function version(file){
  const v=k.load(path.join(process.env.SystemRoot,'System32','version.dll'))
  const size=v.func('uint32_t __stdcall GetFileVersionInfoSizeW(str16, void *)')(file,null)
  if(!size)return '未知'
  const buf=Buffer.alloc(size)
  if(!v.func('int __stdcall GetFileVersionInfoW(str16,uint32_t,uint32_t,void *)')(file,0,size,buf))return '未知'
  const offset=buf.indexOf(Buffer.from('bd04effe','hex'))
  return offset<0?'未知':[10,8,14,12].map(n=>buf.readUInt16LE(offset+n)).join('.')
}
async function inspect(name){
  if(process.arch!=='ia32'||!Object.hasOwn(targets,name))throw Error('无效的进程架构或设备')
  const kernel=k.load('kernel32.dll')
  kernel.func('uint32_t __stdcall SetErrorMode(uint32_t)')(0x8003)
  const add=kernel.func('void * __stdcall AddDllDirectory(str16)')
  const base=path.join(process.env['ProgramFiles(x86)']||process.env.ProgramFiles,'GrgBanking','GRGDevDriver')
  const identity=name==='GrgSp_PhyIdcCRTRF'
  const platform=path.join(base,'..','GRGXFSSP5.0')
  const file=path.join(identity?platform:base,name+'.dll')
  if(identity&&!add(platform))throw Error(platform)
  if(!fs.existsSync(file))throw Error('未找到 '+file)
  for(const dir of [base,'C:\\GrgBanking\\Dunite\\bin'])if(fs.existsSync(dir)&&!add(dir))throw Error(dir)
  const hash=createHash('sha256').update(fs.readFileSync(file)).digest('hex')
  const load=kernel.func('void * __stdcall LoadLibraryExW(str16, void *, uint32_t)')
  const lookup=kernel.func('void * __stdcall GetProcAddress(void *, str)')
  const moduleHandle=kernel.func('void * __stdcall GetModuleHandleW(str16)')
  const h=load(file,null,0xd00)
  if(!h)throw Error('驱动加载失败，请检查 32 位依赖与 Dunite')
  try{
    const labels={RFIDCDev:process.argv[4]==='ICCardReader'?'ICCardReader':'IDCARDREADER',BarcodeScannerDev:'BCR',IOSignalCtrBoardDev:'SIU',SysPrinterDev:'A4Printer'}
    if(['--methods','--session'].includes(process.argv[3])&&!identity){
      const session=require('./methods.cjs').session(k,name,hash,key=>lookup(h,key),labels[name])
      if(process.argv[3]==='--methods')return session.run('all')
      try{
        await new Promise(resolve=>{
          process.once('disconnect',resolve)
          process.on('message',action=>{
            if(!process.connected)return
            try{process.send({data:session.run(action)})}
            catch(error){process.send({error:String(error)})}
          })
        })
      }finally{session.close()}
      return
    }
    const inventory=require('./exports.cjs')
    const symbols=inventory(file,key=>lookup(h,key))
    const names=targets[name]
    for(const n of names)if(!lookup(h,n))throw Error('缺少接口 '+n)
    const automatic=[]
    let detail=identity?'身份证 SP 插件已加载，未验证实际读证':'仅验证加载与接口定位'
    if(name==='BarcodeScannerDev'&&hash==='af550b1a79fd10cb5accef3eb6450e8feba09172ee83127b33aaf54bc58f5911'){
      const out=Buffer.alloc(65536)
      const rc=k.call(lookup(h,'iGetVersion'),k.proto('int32_t __stdcall ScannerVersion(void *)'),out)
      if(rc!==0||out.indexOf(0)<=0)throw Error('iGetVersion 返回 '+rc)
      automatic.push({key:'iGetVersion',rc})
      detail='iGetVersion 返回 '+out.toString('utf8',0,Math.min(128,out.indexOf(0)))
    }
    if(name==='SysPrinterDev'&&hash==='1ff82e271d46bf6a62f1a593984219700a847ce2506a3c4a17828534a93e03c4'){
      const rc=k.call(lookup(h,'iGetDllVersion'),k.proto('int32_t __stdcall PrinterVersion(void *,void *)'),null,null)
      if(rc!==2721)throw Error('iGetDllVersion 返回 '+rc)
      automatic.push({key:'iGetDllVersion',rc,guardOnly:true})
      detail='空参数检查返回 2721（符合预期）'
    }
    const components=[]
    if(identity){
      for(const [dir,lib,exports] of [
        [platform,'GrgSp_IdcLogical_CRTRF',['poCheckInstance','poCreateInstance']],
        [platform,'GrgSp_StorageXfs4_CRTRF',['poCreateStorageCardXfs4']],
        [base,'WltRS',['GetBmp']],
        [base,'RFIDCDev',['hOpenLogicDevice','iGetDevStatus']]
      ]){
        const location=path.join(dir,lib+'.dll')
        const mod=load(location,null,0xd00)
        if(!mod)throw Error('未加载 '+lib)
        try{
          for(const symbol of exports)if(!lookup(mod,symbol))throw Error(lib+' 缺少 '+symbol)
          components.push({lib,version:version(location),exports,symbols:inventory(location,key=>lookup(mod,key))})
        }finally{kernel.func('int __stdcall FreeLibrary(void *)')(mod)}
      }
    }
    return {name,file,hash,automatic,symbols,components,version:version(file),names,detail,msxfs:!!moduleHandle('msxfs.dll')}
  }finally{kernel.func('int __stdcall FreeLibrary(void *)')(h)}
}
inspect(process.argv[2]).then(result=>{
  if(result)console.log(JSON.stringify(result))
}).catch(error=>{
  const message={error:String(error)}
  if(process.connected)process.send(message,()=>process.disconnect())
  else console.log(JSON.stringify(message))
  process.exitCode=1
})
