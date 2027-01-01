---
title: "Keeping the screen alive while data loads"
description: "Click a group and the window turns white. How to keep work off the thread that draws the screen, and how to stop a late answer from replacing a newer one."
category: frontend
date: 2019-07-01
updated: 2027-01-01
period: half
---

Choose a group on the left and a list appears on the right. Click one with a lot of data, and the window freezes and says "Not Responding." A few seconds later the list appears as if nothing had happened.

## Only one thread draws the screen

In WPF, the code behind a button runs on the thread that draws the window. If a query there takes three seconds, nothing is drawn for three seconds. You cannot even move the window.

Send slow work to another thread, and come back only to draw the result.

```csharp
private async void Search_Click(object sender, RoutedEventArgs e)
{
    SearchButton.IsEnabled = false;
    try
    {
        var items = await Task.Run(() => LoadItems());

        Items.Clear();
        foreach (var item in items) Items.Add(item);
    }
    catch (Exception ex)
    {
        ShowError(ex);
    }
    finally
    {
        SearchButton.IsEnabled = true;
    }
}
```

Everything after `await` runs on the screen thread again, so it is safe to change the list there. Touch the list inside `Task.Run`, and you get an error about changing it from the wrong thread. Build the data inside and update the screen outside.

An event handler has to be `async void`. An exception that escapes from it cannot be caught by any caller, and the program closes. Always catch it inside.

## A late answer replaces a newer one

Once the screen stays alive, a new problem appears. Someone clicks group A, and while waiting clicks group B. If B's answer arrives first and A's second, group B is selected and A's list is showing.

This could not happen while the screen was frozen. Cancel the earlier request, so that only the last choice counts.

## The same steps in Vue

`fetch` in the browser does not block the screen while it waits. A late answer can still replace a newer one.

```js
import { onUnmounted } from 'vue'

let controller

const select = async (groupId) => {
  controller?.abort()
  const current = new AbortController()
  controller = current

  try {
    const res = await fetch(`/api/groups/${groupId}/items`, {
      signal: current.signal,
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    items.value = await res.json()
  } catch (e) {
    if (!current.signal.aborted) error.value = e
  }
}

onUnmounted(() => controller?.abort())
```

Each new choice cancels the one before. An error caused by cancelling is not a failure, so it is not shown. Cancel when leaving the page as well.

A browser can freeze too, when you loop over tens of thousands of rows or draw them all at once. Adding `async` does nothing for that, because the calculation still runs on the same thread. Load the data in pages, draw only the visible part, or move heavy work to a Web Worker.

## What to show while waiting

- For quick queries, a loading sign that flashes is worse than none. Show it only after about 0.3 seconds.
- Disable the Save button until it finishes, so that fewer things are saved twice.
- On failure, decide whether to keep the old list or clear it. If you clear it, make "no results" and "something went wrong" look different.

You still have to make the query fast. Three seconds on another thread are still three seconds.
