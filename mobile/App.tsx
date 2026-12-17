import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SettingsProvider, useSettings } from './src/lib/settings';
import ConversationScreen from './src/screens/ConversationScreen';
import SettingsSheet from './src/screens/SettingsSheet';
import TranslateScreen from './src/screens/TranslateScreen';
import { SUN } from './src/theme';

function Main() {
  const { ready } = useSettings();
  const [screen, setScreen] = useState<'translate' | 'conversation'>('translate');
  const [settings, setSettings] = useState(false);
  if (!ready) return <View style={{ flex: 1, backgroundColor: SUN, justifyContent: 'center' }}><ActivityIndicator /></View>;
  return (
    <>
      <StatusBar style={screen === 'conversation' ? 'light' : 'dark'} />
      {screen === 'translate'
        ? <TranslateScreen onConversation={() => setScreen('conversation')} onSettings={() => setSettings(true)} />
        : <ConversationScreen onExit={() => setScreen('translate')} onSettings={() => setSettings(true)} />}
      <SettingsSheet visible={settings} onClose={() => setSettings(false)} />
    </>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <SettingsProvider><Main /></SettingsProvider>
    </SafeAreaProvider>
  );
}
