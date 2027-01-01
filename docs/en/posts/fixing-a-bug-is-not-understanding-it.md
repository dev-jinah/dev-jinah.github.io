---
title: Fixing a Bug Is Not the Same as Understanding It
description: Some thoughts on debugging, moving on too quickly, and making more time to learn from everyday work.
category: retrospective
date: 2026-12-03
canonical: https://medium.com/@dev-jinah/fixing-a-bug-is-not-the-same-as-understanding-it-c53eea798dca
origin: ["https://medium.com/@dev-jinah/fixing-a-bug-is-not-the-same-as-understanding-it-c53eea798dca"]
---

There’s a particular kind of relief that comes with finally fixing a production bug. The error stops appearing in the logs, the application behaves as expected again, and you finally get to close the ticket.

Then it’s on to the next task.

I enjoy that feeling. There’s something satisfying about wrestling with a frustrating problem and finally getting things to work.

Lately, though, I’ve been paying more attention to what I do after a problem is solved — or, more specifically, what I tend not to do.

How often do I go back and look at an issue once it’s resolved? Do I really understand why it happened, or do I just know which change made it go away?

It’s something I’d like to get better at.

## There’s Always Another Ticket

At work, fixing a problem quickly is often the priority, especially when it affects a production service. Users may be experiencing errors, another team might be blocked, or a release could be approaching.

Under those circumstances, getting things working again takes priority over exploring every technical detail.

The problem, at least for me, is what happens afterward.

Once things are back to normal, there’s usually something else waiting for my attention: another bug, a new feature, a meeting, or a deadline. I tell myself I’ll look into the issue more closely when I have some free time, but that rarely happens.

Weeks later, I can often remember what I changed, but not exactly why the change worked.

It’s a habit I’ve noticed in myself. I spend a lot of time solving problems, but not enough time learning from them.

I understand why this happens. There are only so many hours in a workday, and not every issue warrants a lengthy investigation. Still, I think there’s room for me to approach things differently.

## It Works, but Why?

Take a database lock timeout as an example.

Depending on the circumstances, increasing the timeout or retrying a failed transaction might allow an operation to complete. From the application’s perspective, things may appear to be working normally again.

But I’d still like to know what was actually happening behind the scenes.

Which transaction was holding the lock, and why wasn’t it released sooner? Was there something about the transaction boundaries I hadn’t considered? Was the problem caused by concurrent access or an unexpectedly long-running transaction?

If all I remember is that increasing the timeout or adding retry logic helped, I might reach for the same solution the next time I encounter a similar error, even when the underlying cause is different.

In some cases, that could make things worse.

Understanding how transactions interact, on the other hand, can help me make better decisions when designing a batch process, handling concurrent requests, or reviewing someone else’s code.

That’s what makes debugging interesting to me. Investigating a single issue can reveal something about the system that I hadn’t considered before.

The same is true of slow SQL queries, memory issues, and unexpected API responses. There’s often something worth exploring beyond the immediate fix.

I just don’t always make enough time for it.

## Finding a Practical Way to Change

I’ve been thinking about how to improve this without making my everyday work unnecessarily complicated.

Investigating every bug down to the last detail isn’t realistic. Some issues are straightforward, while others deserve a closer look. I need to be selective about where I spend my time.

One thing I’d like to try is keeping short notes on problems I find interesting, recurring issues, or things I don’t fully understand.

Nothing elaborate. Just enough context to come back to the issue later without having to reconstruct everything from scratch.

- What happened? What did I observe, and under what conditions did the issue occur?
- What caused it? Have I confirmed the root cause, or am I still making assumptions?
- Why did the fix work? What actually changed in the system’s behavior?
- Could it happen again? Did I address the underlying cause or just introduce a workaround?
- What did I learn? Is there something here that I could apply to another problem?

For a smaller issue, spending an extra ten or fifteen minutes might be enough. For something more complicated, I might need to reproduce it in a test environment, read through the documentation, or talk it over with another developer.

Even if I can’t investigate further right away, having a few notes gives me something concrete to return to.

I also want to get better at distinguishing what I know from what I assume. Sometimes an issue disappears after a change, but that doesn’t necessarily mean my explanation was correct.

If I haven’t confirmed the cause, I’d rather leave the question open than convince myself I’ve answered it.

## Making Better Use of My Experience

There are technical problems I remember solving years ago, some of which took a considerable amount of time to work through.

Yet if someone asked me today to explain exactly what happened, I’m not sure I could.

I remember parts of the implementation, but the details of my investigation and the reasoning behind my decisions have faded.

I wish I had written more of those things down.

Not because every bug deserves a polished technical article, but because some of those experiences could have been useful references later on.

Rather than treating every issue as an isolated task, I’d like to notice the patterns between them and understand the concepts that connect them.

It would also help me explain my technical decisions to others. Understanding why I chose a particular approach makes it much easier to discuss its trade-offs and consider alternatives.

## Writing as Part of the Process

In [my first article](./becoming-more-than-a-developer), I wrote about wanting to become better at organizing my thoughts and expressing them clearly.

Writing about technical problems feels like a practical way to work on that.

When I try to explain why a bug occurred, I sometimes discover a missing step in my reasoning, an assumption I haven’t verified, or a concept I need to revisit.

Writing helps me notice those gaps.

So I’d like to use this blog to explore some of the problems I’ve run into while building and maintaining software.

Some posts might be about Java or Spring. Others might cover database transactions, SQL performance, or unexpected behavior in systems I thought I understood.

I don’t expect every post to feature a clever solution. Sometimes, I just want to understand why something behaved the way it did.

And if another developer finds my notes helpful or points out something I missed, even better.

## Before I Close the Next Ticket

I know there will still be busy days when I fix something and immediately move on. I’m not expecting to change my habits overnight.

The next time I solve an interesting problem, though, I’d like to spend a little more time understanding it.

Maybe I’ll read through the relevant code again, reproduce the issue under different conditions, or jot down a few thoughts while they’re still fresh.

Or simply pause and ask myself:

Do I know why it works, or do I only know that it works?

I still enjoy the satisfaction of fixing a difficult bug. That hasn’t changed.

I just want to get a little better at learning from the problems I’ve already solved.
