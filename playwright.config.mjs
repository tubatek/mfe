import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir:'tests',
  workers:1,
  use:{ baseURL:'http://127.0.0.1:'+(process.env.TUBATEK_TEST_PORT||4173) },
  webServer:{ command:'node tests/serve.mjs', url:'http://127.0.0.1:'+(process.env.TUBATEK_TEST_PORT||4173), reuseExistingServer:false }
})
