// Lets node run our .ts files directly in tests: "./physics" -> "./physics.ts".
import { registerHooks } from 'node:module'
registerHooks({ resolve: (s, c, next) => next(/^\.{1,2}\//.test(s) && !/\.\w+$/.test(s) ? s + '.ts' : s, c) })
