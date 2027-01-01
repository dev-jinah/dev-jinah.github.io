---
title: "Coming to Vue from WPF: comparing data binding"
description: "One builds desktop screens and the other web pages, but they think alike. What carried over, and what had to be learned again."
category: frontend
date: 2020-01-01
updated: 2027-01-01
period: half
---

I was building Windows screens in C# when I started making web screens with Vue. The language and the platform were both different, yet the first Vue code I saw did not feel that strange. Both are built on the same idea: change the data, and the screen follows.

## The same screen, twice

You type a word, press a button and get a list. In WPF the screen is written in XAML.

```xml
<TextBox Text="{Binding Keyword, UpdateSourceTrigger=PropertyChanged}" />
<Button Content="Search" Command="{Binding SearchCommand}" />
<ListBox ItemsSource="{Binding Results}" />
```

The data lives in a view model.

```csharp
public class SearchViewModel : INotifyPropertyChanged
{
    private string keyword = "";

    public string Keyword
    {
        get => keyword;
        set
        {
            if (keyword == value) return;
            keyword = value;
            PropertyChanged?.Invoke(this,
                new PropertyChangedEventArgs(nameof(Keyword)));
        }
    }

    public ObservableCollection<string> Results { get; } = new();

    public event PropertyChangedEventHandler? PropertyChanged;
}
```

In Vue:

```vue
<script setup>
import { ref } from 'vue'

const keyword = ref('')
const results = ref([])

const search = async () => {
  results.value = await fetchResults(keyword.value)
}
</script>

<template>
  <input v-model="keyword">
  <button @click="search">Search</button>
  <ul>
    <li v-for="item in results" :key="item.id">{{ item.name }}</li>
  </ul>
</template>
```

## What carries over

| WPF | Vue |
|---|---|
| `{Binding Keyword}` | `v-model="keyword"` |
| `ItemsSource` | `v-for` |
| `Command` | `@click` |
| `INotifyPropertyChanged` | `ref`, `reactive` |
| Value converter | `computed` or a function |
| `DependencyProperty` | `props` |

The most useful habit to bring along is changing the data and never the text on the screen. Coming from jQuery, that would have been the part to learn.

## Who announces the change?

In WPF you announce it yourself. Forget to raise `PropertyChanged`, and the data changes while the screen does not. Lists are the same: items added to a `List` do not appear, so you use `ObservableCollection`.

Vue watches values wrapped in `ref` and updates the screen for you. There is much less to write.

Vue screens can fail to update as well. Take a value out of a `reactive` object into a plain variable and the connection is gone. The symptom is the same as a missing notification in WPF, and the same question finds it: who is announcing this change?

## Which way data flows

If you are used to `TwoWay` binding, you want to change the parent's value directly from a child. Props in Vue only flow down. The child asks for a change, and the parent makes it.

It feels like extra work at first, but it leaves fewer places to look when a value is wrong, because only the parent changes it.

## What you have to learn

- **The data is far away.** You ask a server and wait. Loading, failure and no results all need a screen.
- **Refresh.** People reload whenever they like, and everything in memory is gone. Decide whether search conditions belong in the address.
- **Screen size.** A desktop window has a size you can plan for. A page may open at any width.
- **Your code is public.** Anyone can read what you send to the browser. Keep secrets out of it and check permissions on the server.

The last one matters most. Hiding a button was never real protection in an installed program either, but on the web it stops nobody at all.
