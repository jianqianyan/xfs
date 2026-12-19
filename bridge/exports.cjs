// Read named PE32 exports from the installed driver. Resolving a name does not execute it.
const fs=require('node:fs')
module.exports=function inventory(file,resolve){
  const b=fs.readFileSync(file)
  const u16=offset=>b.readUInt16LE(offset),u32=offset=>b.readUInt32LE(offset)
  const pe=u32(60),sections=pe+24+u16(pe+20)
  if(u32(pe)!==0x4550||u16(pe+24)!==267)throw Error('需要 PE32 驱动')
  function section(rva,virtual=false){
    for(let s=sections;s<sections+40*u16(pe+6);s+=40){
      const pos=rva-u32(s+12)
      if(pos>=0&&pos<(virtual?Math.max(u32(s+8),u32(s+16)):u32(s+16)))return {offset:pos+u32(s+20),code:!!(u32(s+36)&0x20000000)}
    }
    throw Error('导出表偏移无效')
  }
  const dir=section(u32(pe+120)).offset
  const count=u32(dir+24),total=u32(dir+20)
  if(count>8192)throw Error('导出数量异常')
  const functions=section(u32(dir+28)).offset
  const names=section(u32(dir+32)).offset,ordinals=section(u32(dir+36)).offset
  const entries=[]
  for(let i=0;i<count;i++){
    const start=section(u32(names+i*4)).offset
    const end=b.indexOf(0,start)
    if(end<start||end-start>2048)throw Error('导出名称异常')
    const key=b.toString('ascii',start,end)
    const ordinal=u16(ordinals+2*i)
    const target=u32(functions+4*ordinal)
    const kind=!section(target,true).code?'数据':key.startsWith('?')?'C++ 内部':key.includes('cJSON')?'通用 JSON':'函数'
    entries.push({key,kind,resolved:!!resolve(key)})
  }
  return {total,entries}
}
