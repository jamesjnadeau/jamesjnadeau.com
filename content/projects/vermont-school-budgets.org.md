---
title: Vermont School Budgets
description: An independent site that puts every Vermont supervisory union's budgets in one place, with a what-if tool for school mergers.
---

# Vermont School Budgets

<div>
	<a href="https://vermont-school-budgets.org/">
		<img class="img-fluid img-rounded" src="/files/vermont-school-budgets.org.png" alt="Screenshot of the Vermont School Budgets home page" />
	</a>
</div>

***

<div>
	<h4 class="content"><a class="btn btn-primary" href="https://vermont-school-budgets.org/">Visit vermont-school-budgets.org</a></h4>
</div>

Every spring Vermonters vote on school budgets, and every spring it's
really hard to figure out what the numbers actually mean. The budget documents
are scattered across 52 supervisory union websites, in whatever format each one
felt like using that year, and the math that turns a budget into your
tax rate is spread across a pile of statutes that keep getting amended.

So I built a site that pulls it all into one place. Every supervisory union has
a page, with its districts, schools, towns, and the budgets I've been able
to collect. There's also a what-if tool that lets you try out merging or closing
schools and see what it would do to your town's education spending and
homestead tax rate.

The part I'm most proud of is that every number can be traced. The raw budget
documents are saved exactly as they were released, and the math engine runs in
your browser and shows its work: every step, its inputs, and the law each number
came from. It reproduces the Tax Department's published district tax rates,
which is how I know it's checking the state's work and not just guessing.

It's also built to show what's missing instead of making things up. A
blank means either the district didn't publish that number or I haven't checked
it against the current law yet, and the site tells you which. Not all of the
budgets have been collected yet, and the coverage page shows exactly
which ones are missing. If you have one, you can send it in.

The whole thing is a static Astro site with the git repository acting as the
data warehouse and GitHub Actions doing the collecting. No server, no database,
no login. It stays neutral too: it does the math and explains it, but it
doesn't score, rank, or recommend anything.
