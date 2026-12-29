import { bindings, defineConfig, exports } from 'cf/config';
import * as entrypoint from './src/index.ts' with { type: 'cf-worker' };

export default defineConfig({
  worker: {
    name: 'vtube-vc-worker',
    entrypoint,
    compatibilityDate: '2026-12-01',
    env: {
      ASSETS: bindings.assets(),
      VOICE_ROOM: bindings.durableObject({
        worker: 'vtube-vc-worker',
        exportName: 'VoiceRoom',
      }),
    },
    exports: {
      VoiceRoom: exports.durableObject({ storage: 'sqlite' }),
    },
  },
});
