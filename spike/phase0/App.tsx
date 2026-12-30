import { requireNativeModule } from 'expo';
import * as Notifications from 'expo-notifications';
import Storage from 'expo-sqlite/kv-store';
import { widgetsDirectory } from 'expo-widgets';
import { useCallback, useEffect, useState } from 'react';
import { AppState, Button, ScrollView, StyleSheet, Text, View } from 'react-native';

import PlantWidget, { type PlantWidgetProps } from './widgets/PlantWidget';

const SUMMARY_ID = 'plant-summary';
const PLAIN_ID = 'plain-test';

type Saved = {
  firstLaunch: string;
  launches: number;
  code: string;
  tapsSeen: number;
  log: string[];
};

function load(): Saved {
  const raw = Storage.getItemSync('phase0');
  return raw
    ? JSON.parse(raw)
    : { firstLaunch: new Date().toISOString(), launches: 0, code: 'none', tapsSeen: 0, log: [] };
}

function save(change: (current: Saved) => Saved) {
  Storage.setItemSync('phase0', JSON.stringify(change(load())));
}

function addLog(line: string) {
  save((s) => ({ ...s, log: [`${new Date().toLocaleTimeString()} ${line}`, ...s.log].slice(0, 30) }));
}

save((s) => ({ ...s, launches: s.launches + 1 }));

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

async function readWidget(): Promise<PlantWidgetProps | undefined> {
  return (await PlantWidget.getTimeline()).at(-1)?.props;
}

/** Copies taps made while the app was closed. Must run before anything writes to the widget. */
async function collectTaps() {
  const widget = await readWidget();
  const seen = load().tapsSeen;
  if (widget && widget.tapCount > seen) {
    save((s) => ({ ...s, tapsSeen: widget.tapCount }));
    addLog(
      `App found ${widget.tapCount - seen} widget tap(s), last at ` +
        `${new Date(widget.lastTapAt).toLocaleTimeString()}. Notification: ${widget.notificationResult}`
    );
  }
  return widget;
}

async function writeWidget(change: Partial<PlantWidgetProps>) {
  const widget = await collectTaps();
  PlantWidget.updateSnapshot({
    code: load().code,
    plantsDue: 3,
    tapCount: load().tapsSeen,
    lastTapAt: widget?.lastTapAt ?? 0,
    notifyAt: 0,
    notificationUpdate: {},
    notificationResult: '',
    ...change,
  });
}

async function schedule(identifier: string, title: string, body: string, date: Date) {
  await Notifications.scheduleNotificationAsync({
    identifier,
    content: { title, body, sound: true },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date },
  });
}

async function sendNewCode() {
  const code = String(Math.floor(1000 + Math.random() * 9000));
  save((s) => ({ ...s, code }));
  await writeWidget({ code });
  addLog(`Sent code ${code} to the widget`);
}

async function startTapTest() {
  const date = new Date(Date.now() + 3 * 60 * 1000);
  await schedule(SUMMARY_ID, 'ORIGINAL from the app', '3 plants to check', date);
  await writeWidget({ notifyAt: date.getTime() });
  addLog(`Tap test started, notification due ${date.toLocaleTimeString()}`);
}

async function startPlainTest() {
  const date = new Date(Date.now() + 60 * 1000);
  await schedule(PLAIN_ID, 'Plain test', 'Arrived while the app was closed', date);
  addLog(`Plain notification due ${date.toLocaleTimeString()}`);
}

async function describeState() {
  const widget = await collectTaps();
  const [permission, pending] = await Promise.all([
    Notifications.getPermissionsAsync(),
    Notifications.getAllScheduledNotificationsAsync(),
  ]);
  const native = requireNativeModule('ExpoWidgets').getAppGroupDiagnostics();
  return JSON.stringify(
    {
      appGroup: native,
      sharedFolder: widgetsDirectory ? 'available' : 'MISSING',
      notificationsAllowed: permission.granted,
      pending: pending.map((n) => `${n.identifier}: ${n.content.title} / ${n.content.body}`),
      widget: widget ?? 'nothing stored yet',
    },
    null,
    2
  );
}

export default function App() {
  const [saved, setSaved] = useState(load);
  const [state, setState] = useState('Loading');

  const refresh = useCallback(async () => {
    try {
      setState(await describeState());
    } catch (error) {
      setState(`ERROR: ${String(error)}`);
    }
    setSaved(load());
  }, []);

  const run = (action: () => Promise<unknown>) => async () => {
    try {
      await action();
    } catch (error) {
      addLog(`ERROR: ${String(error)}`);
    }
    await refresh();
  };

  useEffect(() => {
    refresh();
    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') refresh();
    });
    return () => subscription.remove();
  }, [refresh]);

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={styles.title}>Plant Phase 0</Text>
      <Text style={styles.code}>Code {saved.code}</Text>
      <Text>First launch: {new Date(saved.firstLaunch).toLocaleString()}</Text>
      <Text>Launches: {saved.launches}</Text>
      <Text>Widget taps seen: {saved.tapsSeen}</Text>
      <View style={styles.buttons}>
        <Button title="1. Allow notifications" onPress={run(() => Notifications.requestPermissionsAsync())} />
        <Button title="2. Send new code to widget" onPress={run(sendNewCode)} />
        <Button title="3. Notification in 1 minute" onPress={run(startPlainTest)} />
        <Button title="4. Start widget tap test (3 min)" onPress={run(startTapTest)} />
        <Button title="Refresh this screen" onPress={refresh} />
      </View>
      <Text style={styles.heading}>Log</Text>
      {saved.log.map((line, index) => (
        <Text key={index}>{line}</Text>
      ))}
      <Text style={styles.heading}>Details</Text>
      <Text selectable style={styles.details}>
        {state}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 24, paddingTop: 72, paddingBottom: 48, gap: 6 },
  title: { fontSize: 24, fontWeight: 'bold' },
  code: { fontSize: 32, fontWeight: 'bold', color: '#2E7D32' },
  buttons: { gap: 10, marginVertical: 14 },
  heading: { fontSize: 18, fontWeight: 'bold', marginTop: 12 },
  details: { fontFamily: 'Menlo', fontSize: 11 },
});
