---
title: "Flutter 구조 설계와 감정의 시각화 (Provider & Theme)"
description: "감정을 색으로 기록하는 앱 Hue의 폴더 구조, 테마, 상태 관리를 정한 과정."
category: frontend
date: 2026-01-23
koOnly: true
origin: ["https://velog.io/@jahappy/Flutter-%EA%B5%AC%EC%A1%B0-%EC%84%A4%EA%B3%84%EC%99%80-%EA%B0%90%EC%A0%95%EC%9D%98-%EC%8B%9C%EA%B0%81%ED%99%94-Provider-Theme"]
---

## 시작하며: 기술 위에 감성을 얹는 법

안녕하세요, 지난 포스팅에서 기획한 'Hue' 프로젝트를 본격적으로 시작했습니다. 단순히 기능이 작동하는 앱을 넘어, 사용자에게 **편안한 경험**을 주기 위해 기술적으로 어떤 고민을 했는지 기록해 보려 합니다.

이번 포스팅에서는 앱의 뼈대가 되는 **프로젝트 구조**와, 앱의 분위기를 결정하는 **테마 시스템**, 그리고 **상태 관리**에 대해 다룹니다.

## 1. 유지보수를 고려한 프로젝트 구조 설계

프로젝트가 커져도 길을 잃지 않도록 **Layered Architecture**를 지향하며 폴더를 구성했습니다.

```text
lib/
├── config/          # 테마, 색상 팔레트, 상수 정의
├── models/          # 데이터 모델 (MoodEntry, Mission 등)
├── providers/       # 상태 관리 (ChangeNotifier 기반 로직)
├── services/        # 인프라 로직 (LocalStorage, ImageService)
├── screens/         # UI 화면 (Home, Calendar, Missions)
└── widgets/         # 재사용 가능한 공통 컴포넌트
```

> Tip: Java/Vue를 사용하셨던 경험을 살려, 관심사 분리(Separation of Concerns)를 Flutter에서도 명확히 적용해 보았습니다. 로직은 `Provider`에, UI는 `Screen`에 담았습니다.

## 2. 색깔로 말하는 감정: Palette & Theme

'Hue'의 핵심인 **색상**을 정의하는 과정입니다. 12가지 감정을 직관적인 파스텔 톤으로 정의하고, 앱 전체에 따뜻한 무드를 입혔습니다.

### 감정 컬러 팔레트 정의

단순한 `Color` 값이 아니라, 감정 키워드와 함께 관리되도록 모델링했습니다.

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
  // ... 총 12가지 색상
];
```

### Material 3 테마 설정

Flutter의 `ThemeData`를 활용해 베이지 톤의 기본 배경색과 포인트 컬러를 지정했습니다.

## 3. 상태 관리: 왜 Provider인가?

이번 프로젝트의 상태 관리는 **Provider**를 선택했습니다.

- 이유: 앱 규모가 미니멀하고, 설정이 간편하며, Flutter 팀에서 권장하는 표준적인 방식이기 때문입니다.

### MoodProvider 로직 예시

사용자가 색상을 선택하면 즉시 UI가 반영되고 로컬에 저장되는 흐름을 구축했습니다.

```dart
class MoodProvider extends ChangeNotifier {
  final StorageService _storage = StorageService();
  Map<String, MoodEntry> _entries = {};

  // 오늘 선택한 감정 가져오기
  MoodEntry? get todayEntry => _entries[DateTime.now().toDateKey()];

  // 감정 저장하기
  Future<void> saveMood(Color color) async {
    final entry = MoodEntry(date: DateTime.now(), color: color);
    _entries[entry.dateKey] = entry;
    
    notifyListeners(); // UI에 변경 알림
    await _storage.save(entry); // 로컬 저장소에 영구 저장
  }
}
```

## 4. 기술적 도전과 해결 (Troubleshooting)

### 데이터의 영속성(Persistence) 문제

앱을 껐다 켜도 기록이 남아있어야 합니다. 복잡한 DB(SQLite)보다는 가벼운 데이터 특성을 고려해 `shared_preferences`를 사용했습니다.

- 문제: `Color` 클래스는 JSON으로 바로 저장되지 않음.
- 해결: `color.value`(Flutter 3.27부터는 `toARGB32()`)를 통해 `int` 값으로 변환하여 저장하고, 불러올 때 다시 `Color(intValue)`로 복원하는 직렬화 로직을 모델에 추가했습니다.

## 마치며: 다음 마일스톤

이제 뼈대는 완성되었습니다. 다음 단계에서는 이 모델들을 활용해 실제 사용자가 마주할 화면(UI)을 구현할 예정입니다. 특히 12가지 색상이 화면에 예쁘게 뿌려지는 `ColorPicker`와 달력 뷰를 중점적으로 다뤄보겠습니다.

개발자의 시선에서 코드를 짜지만, 항상 "이 화면이 사용자에게 따뜻하게 느껴질까?"를 자문하며 나아가겠습니다.

다음 기록도 기대해 주세요!
