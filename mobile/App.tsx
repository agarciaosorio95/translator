import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SettingsProvider, useSettings } from './src/lib/settings';
import ConversationScreen from './src/screens/ConversationScreen';
import SettingsSheet from './src/screens/SettingsSheet';
import TranslateScreen from './src/screens/TranslateScreen';

function Main() {
  const { ready } = useSettings();
  const [screen, setScreen] = useState<'translate' | 'conversation'>('conversation');
  const [settings, setSettings] = useState(false);
  if (!ready) return <View style={{ flex: 1, backgroundColor: '#000', justifyContent: 'center' }}><ActivityIndicator color="#3D8BFF" /></View>;
  return (
    <>
      <StatusBar style={screen === 'conversation' ? 'light' : 'dark'} />
      {screen === 'translate'
        ? <TranslateScreen onConversation={() => setScreen('conversation')} onSettings={() => setSettings(true)} />
        : <ConversationScreen onType={() => setScreen('translate')} onSettings={() => setSettings(true)} />}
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
