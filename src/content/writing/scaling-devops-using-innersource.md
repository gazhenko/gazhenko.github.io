---
title: Scaling DevOps using inner source
date: 2019-05-22
description: How do you scale DevOps practices across many product teams and keep your tooling, automation and culture consistent? Inner source is easier to support in the long run and gives teams the flexibility they need.
---

Let's say you're part of a small team of go-get-em engineers, eager to develop amazing software and using the latest of software trends and technologies. You've got your SDLC at its golden state, with automated testing, containers everywhere and Kubernetes to manage it all. Your team is the epitome of agile. You ship software consistently and receive immediate success. Because of this, your team begins to grow. You begin splitting and forming more teams, adding only the best talent and widening the applications' scope and service offerings.

You've added more and more features under your project. Eventually, the teams decide they need a microservices architecture to keep growing quickly. Apps begin splitting and teams work on their own automation and CI/CD pipelines. Six months down the line, multiple teams are handling deployments and testing in completely different ways. It's an operational nightmare, every other deployment needs to be rolled back because of misconfiguration, and support overhead is really killing the teams. Team members inevitably move on to different things and leave spaghetti code for others to support (_good luck_), and new features ship fewer and farther between, even compared to when the team was smaller.

![The "this is fine" dog sitting in a burning room.](../../assets/writing/this-is-fine.jpg)

Okay, so that was probably an exaggeration, but you get the idea. As development organizations grow, there are naturally some growing pains. To stay nimble, there needs to be consistency in how apps handle their SDLC, especially applications with a similar technology stack.

As your team grows, you will see these signs as well. There will be natural break points where pieces of code become unmanageable or highly replicated between applications. Over time, the same "problem" gets solved 20+ ways, wasting dev and support cycles creating and maintaining these pieces. This is where I feel inner source naturally comes into the picture for organizations following DevOps and Agile methodologies.

## What is inner source?

Quoting the king of information on the web ([Wikipedia](https://en.wikipedia.org/wiki/Inner_source)): inner source is the use of open source software development best practices and the establishment of an open source-like culture within organizations. The organization may still develop proprietary software, but internally opens up its development.

> We must work together to succeed as an organization, not just a team.

Inner source for your SDLC gives you:

- consistency between applications
- supportability (less code to maintain)
- flexibility for teams to add and edit features in shared inner source projects
- visibility, as opposed to a separate team supporting that project
- the entry point into GitOps in your organization
- a catalyst for collaboration between multiple teams

At the heart of it, inner source is the macro answer to the [DRY principle](https://en.wikipedia.org/wiki/Don%27t_repeat_yourself). But to really implement it, you'll need a culture change. Traditionally, when teams are solely responsible for developing and shipping code, there can be pushback on inner sourcing because teams feel less _in control_, or don't want extra constraints that make developing harder or even impossible. Collaboration is key here. Just like a scrum team agrees to complete some stories in a sprint, for inner source to work, incubate the thought of _"we must work together to succeed as an organization, not just a team."_

## Don't jump just yet, plan the dive first

Before starting any technical endeavor, it's always good to plan first. This is especially true for inner source. Consider what you actually want to solve. Like I mentioned before, you'll begin to see those WET pieces of code in your SDLC processes, like two very similar apps being deployed almost identically, or maybe your infrastructure isn't even stored in code. These may be good times to develop a process for maintaining these pieces in a more centralized way. Please remember that implementing this is not easy, and it'll take more than one day. It'll require real work and planning to execute well. Getting approval and support from your management can really help.

## Establish ownership over projects

Once you have a plan in place, it's good to have someone to maintain the project. Think of it just like an open source project: someone who understands the domain and can guide its roadmap. You will need people to review and approve PRs as they come in, just like any application.

## A mature CI/CD process

Again, just like any other application you're building, a mature SDLC and automation are necessary for the consistency and supportability of your inner source projects. Without a proper way to build and test changes, you're going to have a bad time, and the project will become more of a chore than a help.

## Begin with one project, and grow when you get some wins

Start your inner source implementation with one project or piece first. Many teams are only going to get on the bandwagon when they feel it's safe to do so, and a good track record is the best proof that inner source will work for your organization. Part of this is making adoption easy, which means writing as many docs and as much training as possible. Plan to spend some cycles supporting teams through the transition by answering questions and training. Also give teams a way to send feedback. It will show you how teams are adopting, what can be improved, and whether you're tackling the right things the right way.

## Example: Terraform

Our organization was planning the move from AWS to GCP, and we decided that infrastructure as code was a must. The industry leader there is [Terraform](https://www.terraform.io/). What we found difficult was managing change control and automation of Terraform across an entire org. We settled on this separation of responsibilities and projects:

- `terraform-modules`: the Git repository where shared modules live
- `terraform-team-project`: a Git repository where a team manages its GCP projects (one set of Terraform scripts for all of a team's GCP projects: dev, staging and prod)

This let us scale quickly and hand the reins to the teams, giving them enough flexibility while keeping a good process that keeps things DRY.

Yes, inner source sounds like a big effort, especially with teams that push back. On top of that, if it's implemented badly, it can hurt communication and effectiveness instead. But in the connected world we live in, collaboration is the only way we can truly succeed in providing the best capabilities and services, and a big part of that is how we ship code. Inner source helps organize and structure these processes so that adoption and scale can be achieved no matter the size of your organization.

-- JG
