// Run on an idle development workstation with the matching GRG DLLs.
const {createSdk}=require('../out/sdk')
const {devices}=require('../out/devices')
const fs=require('node:fs')
async function run(){
  const sdk=createSdk()
  const modules=new Map()
  const attempts=[]
  try{
    for(const [id,device] of devices.entries()){
      const report=await sdk.call(id,'inspect')
      const dll=report.name
      modules.set(dll,{dll,version:report.version,msxfs:report.msxfs,entries:report.symbols.entries})
      const calls=[]
      const actions=id===0&&process.argv.includes('--test-id')
        ? ['open','version','status','iInit','iReadTrack','close']
        : ['open','version','status','close']
      for(const action of actions){
        const value=await sdk.call(id,action)
        if(value.calls.length!==1)throw Error(device.key+' '+action+' did not return exactly one call')
        calls.push(...value.calls.map(({rawHex,...summary})=>summary))
      }
      attempts.push({device:device.label,dll,logical:device.logical,calls})
    }
  }finally{sdk.dispose()}
  const list=[...modules.values()]
  const counts={modules:list.length,named:0,resolved:0,called:0}
  for(const mod of list){
    const calls=new Set(attempts.filter(a=>a.dll===mod.dll).flatMap(a=>a.calls.map(c=>c.key)))
    for(const entry of mod.entries){
      entry.invoked=calls.has(entry.key)
      counts.named++
      counts.resolved+=Number(entry.resolved)
      counts.called+=Number(entry.invoked)
      calls.delete(entry.key)
    }
    if(calls.size)throw Error('Unexpected method '+[...calls])
  }
  const result={time:new Date(),scope:'开发机检测，调用返回不等于业务成功',counts,mode:"direct",attempts,modules:list}
  fs.mkdirSync('release',{recursive:true})
  fs.writeFileSync('release/GRG-'+require('../package.json').version+'-report.json',JSON.stringify(result,null,2))
  console.log(counts)
  for(const attempt of attempts)console.log(attempt.logical,attempt.calls.map(c=>c.key+'='+c.rc).join(', '))
  if(counts.named!==counts.resolved)process.exitCode=1
}
run().catch(error=>{console.error(error);process.exitCode=1})
