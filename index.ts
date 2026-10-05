import { registerRootComponent } from 'expo';

// The same repo builds two web apps. Ellie Studio (teachers build their own Ellie) is selected
// with EXPO_PUBLIC_APP_MODE=studio; see scripts/studio.js. Everything else is the Ellie app.
const App = process.env.EXPO_PUBLIC_APP_MODE === 'studio'
  ? require('./studio/StudioApp').default
  : require('./App').default;

registerRootComponent(App);
