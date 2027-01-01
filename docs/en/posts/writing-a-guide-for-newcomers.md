---
title: "Why guides written by the developer are hard to use"
description: "The gap between what you know and what the reader does not. Four questions to answer for every field on an admin page."
category: retrospective
date: 2023-07-01
updated: 2027-01-01
period: half
---

After building an admin page, you have to write the guide. You take a screenshot of each menu and describe the fields. It feels complete, but the questions keep coming, because the guide only says what people can already see.

```text
Bad:  Delivery group - Select a delivery group.

Good: Delivery group
      Products that are shipped together.
      Choose "Fresh" for chilled items and "Standard" for the rest.
      If you leave it empty, it becomes "Standard"
      and will not go on a refrigerated truck.
      Changes apply from the next shipment.
```

There is nothing wrong in the first version. The reader has learned nothing either.

## Answer four questions for each field

1. **What is it?** Use plain words, and do not just repeat the name.
2. **How do I choose?** Say what to pick in which situation.
3. **What if I leave it empty?** Will it refuse to save, or use a default?
4. **When does it take effect?** Now, or tomorrow? Can I undo it?

Most people open a guide for the second and third. The person who built the page leaves them out, because the answers seem too obvious.

## Leave out what everyone knows

"Select from the list" and "press Save" are not needed. Use the space for what only you know: which field wins if both are filled in, or why that button is grey.

If it is hard to tell the difference, sit next to someone who has never seen the page and watch. Resist the urge to explain. Where they stop is where you need to write.

## Organise it by task, not by menu

Guides usually follow the order of the menus. The reader arrives thinking, "I want to change the delivery address." Choose the five most common tasks, and put a complete walkthrough of each at the front. The description of each menu can follow, like a dictionary.

## Do not say the same thing everywhere

Explaining permissions on every page looks helpful. When they change, you have to edit every page, and you will miss one or two. Write it once and link to it.

Long prefixes and numbers in titles are similar. Every time you move a page, you have to change them all.

## If the explanation is long, look at the page

If it stays long however you write it, the writing may not be the problem. Perhaps the field has a difficult name, there is no default, or the error message does not say why. Renaming one field is often better than three paragraphs of guide.

When a question comes in, add the answer to the guide as well. When the same question comes three times, change the page.

## When you have finished

Give the guide to someone new and ask them to do one task with it. Fix every place where they ask a question. When there are no more questions, you are done.
