# nicetrykiddo’s portfolio

Visitors should be able to identify the researcher, read a credited finding, see the CTF team’s record, and inspect the projects behind each skill.

## Structure and acceptance criteria

| Area | Design decision | Acceptance check |
| --- | --- | --- |
| Identity | Use the public handle and a hawkmoth as the visual signature. Pair a printed plate with an ASCII interpretation of the same illustration. | The identity, summary, and work link are immediately visible on desktop. Both views work with keyboard and touch. |
| Fieldwork | Give the Gitea disclosure and ContextForge their own editorial spreads, project pages and primary-source links. | Each card opens a distinct, directly addressable page and each page has a path back to the index. |
| Competition | Credit movrax60 for team finishes and link the roster and results. | Team placings clearly belong to the team and match CTFtime. |
| Toolkit | Organize demonstrated skills, frameworks, libraries and tools by what they support. | Every category has a concrete example or public project manifest. |
| Contact | Link the public professional profiles associated with the handle. | Contact and navigation work on phone, desktop and keyboard. |
| Motion | Resolve one stippled specimen into print, allow it to be switched back to ASCII, and give physical controls short feedback. | The reading position remains stable. Reduced-motion visitors see a finished plate immediately. |
| Polish | Review desktop and mobile screenshots, focus order, touch targets, layout overflow, missing resources, and script failures. | Repeat checks after changes, including with JavaScript disabled. |

## Skills and implementation choices

The strongest skills for this brief are editorial hierarchy, source verification, specimen illustration, responsive typography, accessible interaction design, motion choreography, and browser-based visual QA. The site uses self-hosted fonts, semantic HTML, CSS Grid, a small JavaScript module and optimized WebP imagery. Python and Pillow prepare the images and Playwright exercises the result in a real browser.

For a larger publication, Astro would fit a static case-study collection. For a team site with an application layer, the author’s movrax60 project already demonstrates Next.js, React and TypeScript. GSAP or Anime.js suit more elaborate timelines, Three.js suits interactive 3D scenes, and Apache ECharts suits a competition statistics explorer. This portfolio’s specimen transition and two case studies fit native CSS and JavaScript. The reel-by-reel reference notes accompany this plan.

## Frameworks, libraries, and tools worth knowing for this design

| Need | Best fit here | Where a different choice earns its cost |
| --- | --- | --- |
| Layout and publishing | HTML, CSS Grid, and responsive images keep three directly linked pages small and portable. | Astro content collections would support a growing publication with shared layouts. [Astro documentation](https://docs.astro.build/en/concepts/why-astro/) |
| UI components | Native links, buttons, and disclosure controls cover the complete interaction set. | React Bits, Watermelon UI, and Kokonut UI appear in the reel roundup. They offer examples to evaluate when a React interface needs a more elaborate component. [Component roundup](https://www.instagram.com/reel/DgKmsp3xCkv/) |
| Motion | CSS opacity transitions, easing, and reduced-motion queries handle the specimen change. | Anime.js or GSAP fits a multi-stage timeline. Three.js suits a genuinely three-dimensional subject. [Anime.js](https://animejs.com/) · [Three.js](https://threejs.org/) |
| Data | A semantic HTML table keeps all three team finishes available to screen readers and text browsers. | Apache ECharts would help explore a larger history by event or season. [Apache ECharts](https://echarts.apache.org/) |
| Art direction and polish | Taste Skill, the Sites design guidance, ImageGen, and the supplied Unslop guide informed the identity and visual review. | The workflow reel also identifies Emil Kowalski’s skills for motion craft, Impeccable for design critique, and Figma MCP for an existing design-file workflow. [Workflow reel](https://www.instagram.com/share/BAd5H-dynW/) |
| Verification | Playwright in Chromium for keyboard, touch, navigation, layout, and image-failure tests. Axe-core for automated accessibility checks. | Actual device testing would add coverage for mobile browser chrome and touch ergonomics. |
