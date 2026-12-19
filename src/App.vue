<script setup lang="ts">
import {onMounted,ref} from 'vue'
import BusinessHome from './BusinessHome.vue'
import DeviceTest from './DeviceTest.vue'
import {useConsole} from './store'

const testing=ref(location.hash==='#test')
const store=useConsole()
onMounted(()=>{ if(!testing.value)window.terminal.ready() })
</script>
<template>
  <header class="topbar">
    <div class="brand"><b>I64P</b> 自助服务系统</div>
    <nav aria-label="主导航">
      <button :aria-pressed="!testing" :disabled="store.busy" @click="testing=false">业务首页</button>
      <button :aria-pressed="testing" :disabled="store.busy" @click="testing=true">设备测试</button>
    </nav>
  </header>
  <BusinessHome v-if="!testing"/>
  <DeviceTest v-else/>
</template>
<style>
*{box-sizing:border-box}
body{margin:0;font:15px "Microsoft YaHei",sans-serif;background:#f2f6f8;color:#193248}
.topbar,.brand,.topbar nav{display:flex;align-items:center;gap:14px}
.topbar{background:#132e43;color:white;padding:14px 5%;justify-content:space-between}
.brand{font-size:18px;font-weight:600}
.brand b{color:#65e2c9;letter-spacing:2px}
.topbar button{border:0;background:transparent;color:#c3d2df;padding:12px 22px;font:inherit;cursor:pointer;border-radius:8px}
.topbar button:hover,.topbar button[aria-pressed=true]{color:white;background:#275067}
button:focus-visible{outline:3px solid #16bca4;outline-offset:2px}
</style>
