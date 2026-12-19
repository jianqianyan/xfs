import type {WebContents} from 'electron'

export async function checkNavigation(web:WebContents,testId=false){
  await web.executeJavaScript(`(async()=>{
    const el=selector=>document.querySelector(selector)
    const wait=async test=>{
      for(let i=0;i<500;i++){
        if(test())return
        await new Promise(resolve=>setTimeout(resolve,30))
      }
      throw Error('Navigation timeout '+document.body.innerText.slice(0,350))
    }
    const click=async selector=>{
      const button=el(selector)
      if(!button||button.disabled)throw Error('Button unavailable '+selector)
      button.click()
      await Promise.resolve()
      await wait(()=>!el('nav button').disabled)
    }
    const action=async name=>{
      await click('[data-action="'+name+'"]')
      await wait(()=>el('[data-response]'))
      const r=JSON.parse(el('[data-response]').textContent)
      if(r.action!==name||r.mode!=='direct'||!r.responded)throw Error(JSON.stringify(r).slice(0,250))
      return r.data
    }
    if(!el('#business-home')||el('#device-test'))throw Error('Unexpected startup page')
    await click('nav button:last-child')
    await wait(()=>el('[data-device]')&&!el('nav button').disabled)
    await wait(()=>el('[data-paths]'))
    await click('[data-paths] summary')
    if(document.querySelectorAll('[data-paths] button').length!==4)throw Error('Missing directory controls')
    if(!el('[data-paths] small').textContent.trim())throw Error('Missing directory')
    for(let i=0;i<5;i++){
      await click('[data-device="'+i+'"]')
      if(document.querySelectorAll('[data-action]').length!==(i===0?7:5))throw Error('Unexpected buttons')
      for(const name of ['iInit','iReadTrack']){
        if(!!el('[data-action="'+name+'"]')!==(i===0))throw Error('Unexpected '+name)
      }
      if(i===0&&${testId}){
        const init=await action('iInit')
        if(!init.opened||init.calls.at(-1)?.key!=='iInit')throw Error('ID init failed to return')
        const read=await action('iReadTrack')
        if(!read.opened||read.calls.length!==1||read.calls[0].segmentBytes?.length!==3)throw Error('ID read failed to return')
        if(read.calls[0].rawHex||el('[data-raw]'))throw Error('Raw data visible by default')
        await click('[data-toggle-raw]')
        const slots=JSON.parse(el('[data-raw]').textContent).rawHex
        if(slots.length!==3||slots.some(s=>!/^[0-9a-f]{256}$/.test(s)))throw Error('Invalid raw segments')
        await action('close')
        if(el('[data-toggle-raw]'))throw Error('Raw data still visible')
      }
      const report=await action('inspect')
      if(report.msxfs||!report.symbols.entries.length)throw Error('Driver check failed')
      for(const key of ['open','version','status','close']){
        const d=await action(key)
        if(d.calls.length!==1||d.opened!==(key!=='close'))throw Error(JSON.stringify(d))
      }
      const d=await action('status')
      if(d.opened||d.calls.length!==3)throw Error('Temporary session did not close')
    }
    await click('[data-batch]')
    await action('open')
    await click('nav button:first-child')
    await wait(()=>el('#business-home')&&!el('#device-test')&&!el('nav button').disabled)
    await click('nav button:last-child')
    await wait(()=>el('[data-device]')&&!el('nav button').disabled)
    await click('[data-device="4"]')
    if((await action('close')).calls.length!==0)throw Error('Leaked session')
  })()`)
}
