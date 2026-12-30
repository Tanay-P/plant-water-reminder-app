import { Button, Text, VStack } from '@expo/ui/swift-ui';
import { containerBackground, font } from '@expo/ui/swift-ui/modifiers';
import { createWidget } from 'expo-widgets';

// Values are stored in UserDefaults, which cannot hold null: use 0 or '' for "none".
export type PlantWidgetProps = {
  /** Random code written by the app, so we can see that app data reached the widget. */
  code: string;
  plantsDue: number;
  tapCount: number;
  lastTapAt: number;
  /** When the pending test notification fires (ms), or 0. */
  notifyAt: number;
  /** Set by a tap. Read by our patch in expo-widgets' AppIntent.swift. */
  notificationUpdate: { identifier?: string; title?: string; body?: string; timestamp?: number };
  /** Written by the patch: what happened when the widget updated the notification. */
  notificationResult: string;
};

const PlantWidget = (props: PlantWidgetProps) => {
  'widget';
  return (
    <VStack spacing={4} modifiers={[containerBackground('#E3F4E1', 'widget')]}>
      <Text modifiers={[font({ weight: 'bold', size: 20 })]}>{`Code ${props.code}`}</Text>
      <Text modifiers={[font({ size: 13 })]}>{`Due ${props.plantsDue} · Taps ${props.tapCount}`}</Text>
      <Button
        label="Watered"
        target="watered"
        onPress={() => {
          const plantsDue = Math.max(0, props.plantsDue - 1);
          return {
            plantsDue,
            tapCount: props.tapCount + 1,
            lastTapAt: Date.now(),
            notificationResult: 'not attempted',
            notificationUpdate:
              props.notifyAt > Date.now()
                ? {
                    identifier: 'plant-summary',
                    title: 'UPDATED by the widget',
                    body: `${plantsDue} plants left to check`,
                    timestamp: props.notifyAt,
                  }
                : {},
          };
        }}
      />
    </VStack>
  );
};

export default createWidget<PlantWidgetProps>('PlantWidget', PlantWidget, {
  code: 'none',
  plantsDue: 0,
  tapCount: 0,
  lastTapAt: 0,
  notifyAt: 0,
  notificationUpdate: {},
  notificationResult: '',
});
