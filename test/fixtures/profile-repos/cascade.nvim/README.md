> **Status: beta.** A fixture of the wkd tests: this sentence is the status note the profile hides.

# cascade.nvim

```
 cascade fixture banner
```

A fixture repository for the page profile test of wkd: a plugin whose profile reorders, hides and highlights blocks.

## Why a cascade

Each step hands its result to the next, so a slow step never blocks the editor. The **excerpt** of the profile shows this section as [text](docs/api.md).

<img src="x.png" onerror="alert(1)">

- `:Cascade run` takes the current buffer
- a step that fails stops the ones after it

```lua
require("cascade").setup({ steps = { "format", "lint", "a-very-long-step-name-that-does-not-fit-on-a-phone-at-all-and-must-scroll" } })
```

## Install

Not part of the excerpt.
