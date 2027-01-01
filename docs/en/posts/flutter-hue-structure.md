---
title: "Structuring Hue, a Flutter app that records moods as colours"
description: "The folder structure, theme and state management behind a small personal project."
category: frontend
date: 2026-01-23
origin: ["https://velog.io/@jahappy/Flutter-%EA%B5%AC%EC%A1%B0-%EC%84%A4%EA%B3%84%EC%99%80-%EA%B0%90%EC%A0%95%EC%9D%98-%EC%8B%9C%EA%B0%81%ED%99%94-Provider-Theme"]
---

Hue is a small app I am building to record how each day felt, using colours. I usually work with Java and Vue.js, so this was a chance to apply familiar ideas in Flutter.

This post covers the project structure, the theme and how the app manages state.

## Project structure

I separated the code by responsibility, so that I can still find things as it grows.

```text
lib/
├── config/      # theme, colours, constants
├── models/      # MoodEntry, Mission and other data
├── providers/   # state and logic
├── services/    # local storage, images
├── screens/     # home, calendar, missions
└── widgets/     # shared components
```

Logic lives in `providers` and the interface in `screens`. It is the same separation of concerns I use in server projects.

## Turning moods into colours

The app has twelve moods, each with a soft pastel colour. I keep the colour and its names together.

```dart
// lib/config/constants.dart
class MoodColorData {
  final Color color;
  final String moodKo;
  final String moodEn;

  const MoodColorData({required this.color, required this.moodKo, required this.moodEn});
}

const List<MoodColorData> moodPalette = [
  MoodColorData(color: Color(0xFFFFB3BA), moodKo: '설렘', moodEn: 'Excitement'),
  MoodColorData(color: Color(0xFFBAE1FF), moodKo: '평온', moodEn: 'Calm'),
  // ... twelve in total
];
```

The theme uses Material 3 with a warm beige background.

## Why Provider?

The app is small, and Provider needs little setup. When the user picks a colour, the screen updates right away and the entry is saved on the device.

```dart
class MoodProvider extends ChangeNotifier {
  final StorageService _storage = StorageService();
  Map<String, MoodEntry> _entries = {};

  MoodEntry? get todayEntry => _entries[DateTime.now().toDateKey()];

  Future<void> saveMood(Color color) async {
    final entry = MoodEntry(date: DateTime.now(), color: color);
    _entries[entry.dateKey] = entry;

    notifyListeners();          // update the screen
    await _storage.save(entry); // save on the device
  }
}
```

## A small problem: saving a colour

Entries must still be there after the app is closed. The data is light, so I used `shared_preferences` and not a database such as SQLite.

A `Color` cannot be written to JSON directly. I convert it to an integer with `color.value`, or `toARGB32()` from Flutter 3.27, and turn it back into a `Color` when loading.

## What comes next

The next step is the screens themselves, starting with the colour picker and the calendar. While writing the code, I keep coming back to one question: will this feel warm to the person using it?
