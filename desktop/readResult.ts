// Only return diagnostic metadata. Never send a card, photo, ATR or barcode to the renderer.
export type ReadMemory=(address:number,size:number)=>Buffer
export function summarizeRead(id:number,ptr:number,read:ReadMemory){
  if(![0,1,2].includes(id))throw Error('不支持读取')
  const wanted=id===0?1:8
  for(let i=0;i<16;i++){
    const item=read(ptr+4*i,4).readUInt32LE()
    if(!item)break
    if(id===2){
      const barcode=read(item,6)
      const body=read(barcode.readUInt32LE(2),6)
      const bytes=body.readUInt16LE()
      if(!bytes||!body.readUInt32LE(2))throw Error('扫码数据为空')
      return {symbology:barcode.readUInt16LE(),bytes}
    }
    const card=read(item,12)
    if(card.readUInt16LE()!==wanted)continue
    const status=card.readUInt16LE(2)
    if(status)throw Error('读卡数据状态 '+status)
    const bytes=card.readUInt32LE(4), address=card.readUInt32LE(8)
    if(!address||!bytes||bytes>65536)throw Error('读卡数据长度异常')
    if(id===1)return {atrBytes:bytes}
    // The installed CH profile uses ANSI with pipe-delimited key=value fields.
    const data=read(address,bytes)
    try{
      const text=data.toString('latin1').replace(/\0+$/,'')
      const fields=['Name','Sex','SexCode','Nation','Born','Address','IDCardNo','GrantDept','UserLifeBegin','UserLifeEnd']
      const present=fields.filter(key=>new RegExp('(?:^|[|])'+key+'=[^|\\x00]+').test(text))
      return {bytes,present,missing:fields.filter(f=>!present.includes(f)),
        format:present.length?'已匹配部分或全部字段':'未匹配身份证键值格式，不能确认读证成功'}
    }finally{data.fill(0)}
  }
  throw Error('没有返回请求的数据源')
}
