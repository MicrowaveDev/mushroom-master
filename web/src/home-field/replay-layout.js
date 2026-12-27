import { defineAsyncComponent } from 'vue/dist/vue.esm-bundler.js';

export const loadArena = () => import('./Arena.js');
// The shared detail viewer also registers a default layout. Supply the same
// lazy Arena there so it never pulls in a second battle screen.
export const ReplayScreen = defineAsyncComponent(loadArena);
