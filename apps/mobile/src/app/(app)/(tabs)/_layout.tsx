import { Tabs } from 'expo-router';

import { Icon } from '@/ui';

export default function TabsLayout() {
  return (
    <Tabs>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarAccessibilityLabel: 'Home',
          // The flows tap the tab by id: an emulator's navigation bar has its
          // own "Home" button, which the label alone would also match.
          tabBarButtonTestID: 'tab-home',
          tabBarIcon: ({ focused }) => (
            <Icon
              name={focused ? 'home' : 'home-outline'}
              color={focused ? 'primary' : 'textMuted'}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Settings',
          tabBarAccessibilityLabel: 'Settings',
          tabBarButtonTestID: 'tab-settings',
          tabBarIcon: ({ focused }) => (
            <Icon
              name={focused ? 'settings' : 'settings-outline'}
              color={focused ? 'primary' : 'textMuted'}
            />
          ),
        }}
      />
    </Tabs>
  );
}
