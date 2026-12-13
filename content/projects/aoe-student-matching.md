---
title: Automated Student Matching
description: An automated system that assigns a unique ID to every student in Vermont, replacing 20 hours a week of manual matching.
---

# Automated Student Matching

<div>
	<a href="https://datacollection.education.vermont.gov/Forms/student_match_upload/">
		<img class="img-fluid img-rounded" src="/files/aoe-student-match-upload.png" alt="Screenshot of the Student Match Upload form on the Agency of Education Data Collection and Reporting Knowledge Base" />
	</a>
</div>

***

<div>
	<h4 class="content"><a class="btn btn-primary" href="https://datacollection.education.vermont.gov/Forms/student_match_upload/">See the Student Match Upload</a></h4>
</div>

*Part of my work as Education Data Administrator at the Vermont Agency of Education (2019–2026).*

Every student in Vermont gets a unique state ID, and someone has to make sure the
same kid doesn't end up with two of them. For years that was done by one staff
member in an Access database, about 20 hours a week, every week. The process
lived in his head.

In 2021 I worked with him to build an automated student matching system. It moved
the work to a SharePoint list based system, with Python scripts running the
automation.

Now the process is in code instead of in one person's head. The system does the
hard work of finding the matches, and the hard cases go to him to review. He
handles the review and the communications, which cut way down on the manual
touchpoints and freed up his time for other work.
