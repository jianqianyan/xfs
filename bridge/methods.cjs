// Local diagnostic only. These inferred 32-bit signatures are build-specific.
const expected={
  BarcodeScannerDev:'af550b1a79fd10cb5accef3eb6450e8feba09172ee83127b33aaf54bc58f5911',
  SysPrinterDev:'1ff82e271d46bf6a62f1a593984219700a847ce2506a3c4a17828534a93e03c4',
  RFIDCDev:'f36ae6539aa742289be4ae3b7276bef6412d660a5e433feb7097ac1cd8e90661',
  IOSignalCtrBoardDev:'102fe296b1b7a6de0cbeb91df710a79f49262acd8f51a231a624870621a85b61'
}
function session(k,name,hash,lookup,logical){
  if(hash!==expected[name]||process.arch!=='ia32')throw Error('未核对的驱动版本')
  const calls=[]
  function invoke(result,key,...args){
    const ptr=lookup(key)
    if(!ptr)throw Error(key+' missing')
    const proto=k.proto(result+' __stdcall Probe'+key+'('+args.map(()=>'void *').join(',')+')')
    const value=k.call(ptr,proto,...args)
    calls.push({key,rc:result==='void *'?!!value:result==='void'?'returned':value})
    return value
  }

  const printer=name==='SysPrinterDev'
  const closeKey=printer?'vDestroyInstance':name==='IOSignalCtrBoardDev'?'vCloseLigicDevice':'vCloseLogicDevice'
  let handle=null
  function open(){
    if(handle)throw Error('实例已经打开')
    if(printer){
      const slot=Buffer.alloc(4)
      invoke('int32_t','iCreateInstance',slot)
      handle=slot.readUInt32LE()?BigInt(slot.readUInt32LE()):null
    }else{
      const label=Buffer.alloc(256)
      label.write(logical,'ascii')
      handle=invoke('void *','hOpenLogicDevice',label)
    }
    if(!handle||handle===4294967295n){
      handle=null
      throw Error('未取得实例 '+JSON.stringify(calls.at(-1)))
    }
  }
  function close(){
    if(!handle)return
    const current=handle
    handle=null
    invoke('void',closeKey,current)
  }
  function query(action){
    const out=Buffer.alloc(65536),error=Buffer.alloc(65536)
    const isVersion=action==='version'
    if(printer){
      invoke('int32_t',isVersion?'iGetDllVersion':'iGetStatus',handle,out)
    }else if(name==='RFIDCDev'){
      invoke('int32_t',isVersion?'iGetVersionInfo':'iGetDevStatus',handle,out,error)
    }else if(name==='IOSignalCtrBoardDev'){
      if(isVersion)invoke('int32_t','iGetVersion',handle,out)
      else invoke('int32_t','iGetIODevStatus',handle,out,error)
    }else if(isVersion){
      invoke('int32_t','iGetVersion',out)
      const end=out.indexOf(0)
      if(end>0&&end<128)calls.at(-1).version=out.toString('utf8',0,end)
    }else invoke('int32_t','iGetStatus2',handle,error)
    const call=calls.at(-1)
    call.outputWritten=out.some(Boolean)
    if(error.some(Boolean))call.errorWords=[0,4,8,12].map(i=>error.readUInt32LE(i))
    if(isVersion&&name==='IOSignalCtrBoardDev'&&call.rc===0){
      const text=out.toString('ascii',0,64).split(String.fromCharCode(0))[0]
      if(/^[Vv]?[0-9.]{3,32}$/.test(text))call.version=text
    }
  }
  // RFIDCDev 2.2.8.2 only. Mirror the x86 CRTRF provider's fixed call shapes.
  // No caller-supplied native flags, pointers or buffer sizes.
  function idOperation(action){
    if(name!=='RFIDCDev'||logical!=='IDCARDREADER')throw Error('仅支持身份证阅读器')
    const fn=lookup(action)
    if(!fn)throw Error('驱动没有导出 '+action)
    const init=action==='iInit'
    const signature=init
      ? 'int32_t __stdcall GrgIdInit(void *, int32_t, void *)'
      : 'int32_t __stdcall GrgIdReadTrack(void *, void *, void *)'
    const proto=k.proto(signature)
    const temporary=!handle&&!init
    if(!handle)open()
    const error=Buffer.alloc(4096)
    const track=Buffer.alloc(4096)
    try{
      // The SP sets the format byte and supplies three 128-byte slots.
      track[0]=0xf5
      const rc=k.call(fn,proto,handle,init?1:track,error)
      const call={key:action,rc}
      if(error.some(Boolean))call.errorWords=[0,4,8,12].map(i=>error.readUInt32LE(i))
      if(!init){
        // Preserve embedded zeros and padding, excluding the input format byte.
        const slots=[1,129,257].map(offset=>track.subarray(offset,offset+128))
        call.rawHex=slots.map(slot=>slot.toString('hex'))
        call.segmentBytes=slots.map(slot=>{
          const end=slot.indexOf(0)
          return end<0?slot.length:end
        })
        call.outputWritten=slots.some(slot=>slot.some(Boolean))
      }
      calls.push(call)
    }finally{
      track.fill(0)
      error.fill(0)
      if(temporary)close()
    }
  }
  return {close,run(action){
    calls.length=0
    if(action==='open')open()
    else if(action==='close')close()
    else if(action==='iInit'||action==='iReadTrack')idOperation(action)
    else if(['version','status','all'].includes(action)){
      const temporary=!handle
      if(temporary)open()
      try{
        if(action!=='status')query('version')
        if(action!=='version')query('status')
      }finally{if(temporary)close()}
    }else throw Error('未知方法')
    return {name,logical,action,opened:!!handle,calls:calls.splice(0)}
  }}
}
module.exports=(...args)=>session(...args).run('all').calls
module.exports.session=session
