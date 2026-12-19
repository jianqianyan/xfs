// Local diagnostic only. These inferred 32-bit signatures are build-specific.
const expected={
  BarcodeScannerDev:'af550b1a79fd10cb5accef3eb6450e8feba09172ee83127b33aaf54bc58f5911',
  SysPrinterDev:'1ff82e271d46bf6a62f1a593984219700a847ce2506a3c4a17828534a93e03c4',
  RFIDCDev:'f36ae6539aa742289be4ae3b7276bef6412d660a5e433feb7097ac1cd8e90661',
  IOSignalCtrBoardDev:'102fe296b1b7a6de0cbeb91df710a79f49262acd8f51a231a624870621a85b61'
}
module.exports=function methods(k,name,hash,lookup,logical){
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
  const out=Buffer.alloc(65536),error=Buffer.alloc(65536)
  const printer=name==='SysPrinterDev'
  let handle
  if(printer){
    const slot=Buffer.alloc(4)
    invoke('int32_t','iCreateInstance',slot)
    handle=slot.readUInt32LE()?BigInt(slot.readUInt32LE()):null
  }else{
    const label=Buffer.alloc(256)
    label.write(logical,'ascii')
    handle=invoke('void *','hOpenLogicDevice',label)
  }
  if(!handle||handle===4294967295n)return calls
  try{
    if(printer){
      invoke('int32_t','iGetDllVersion',handle,out)
      calls.at(-1).outputWritten=out.some(Boolean)
      out.fill(0)
      invoke('int32_t','iGetStatus',handle,out)
      calls.at(-1).outputWritten=out.some(Boolean)
    }else if(name==='RFIDCDev'){
      invoke('int32_t','iGetVersionInfo',handle,out,error)
      calls.at(-1).outputWritten=out.some(Boolean)
      error.fill(0);out.fill(0)
      invoke('int32_t','iGetDevStatus',handle,out,error)
      calls.at(-1).errorWords=[0,4,8,12].map(i=>error.readUInt32LE(i))
    }else if(name==='IOSignalCtrBoardDev'){
      invoke('int32_t','iGetVersion',handle,out)
      calls.at(-1).outputWritten=out.some(Boolean)
      out.fill(0)
      invoke('int32_t','iGetIODevStatus',handle,out,error)
    }else invoke('int32_t','iGetStatus2',handle,error)
  }finally{
    invoke('void',printer?'vDestroyInstance':name==='IOSignalCtrBoardDev'?'vCloseLigicDevice':'vCloseLogicDevice',handle)
  }
  return calls
}
