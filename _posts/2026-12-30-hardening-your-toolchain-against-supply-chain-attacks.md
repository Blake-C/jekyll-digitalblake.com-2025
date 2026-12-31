---
layout: post
title: 'Hardening Your Toolchain Against Supply Chain Attacks'
description: 'How to protect your machine from supply chain attacks with a Software Bill of Materials (SBOM), waiting periods, pinned versions, Docker containers, VMs, and sandboxing.'
date: 2026-12-30 15:05:00 CST -0600
categories: ['Articles']
tags: ['security', 'supply-chain', 'docker', 'macos', 'homebrew', 'npm', 'virtual-machines']
image: '/assets/uploads/2026/12/hardening-your-toolchain-against-supply-chain-attacks-og.webp'
thumbnail: '/assets/uploads/2026/12/hardening-your-toolchain-against-supply-chain-attacks.webp'
---

In 2026, we saw a host of different supply chain attacks in varying degrees. Individual applications had their sub-packages attacked, and compromised developer accounts spread malware across different package managers. Even AI tools were compromised, in a way that allowed malicious scripts to be injected via settings files such as `.claude/settings.json`.

Examples from this year, in date order:

- **Cline CLI, February 17:** Someone used an npm token that should have been revoked to publish `cline@2.3.0`, which [installed a second AI agent called OpenClaw](https://cline.bot/blog/post-mortem-unauthorized-cline-cli-npm) on users' machines.
- **Trivy, March 19:** Attackers [moved 76 of the 77 version tags](https://github.com/aquasecurity/trivy/security/advisories/GHSA-69fq-xp46-6x23) of the security scanner's GitHub Action to code that stole credentials.
- **Axios, March 31:** Two malicious versions, published from a compromised maintainer account, [installed a remote access trojan](https://securitylabs.datadoghq.com/articles/axios-npm-supply-chain-compromise/).
- **Shai-Hulud, May 11:** The worm started with 42 TanStack packages and [reached about 170 packages by the end of the day](https://snyk.io/blog/tanstack-npm-packages-compromised/). I wrote about [how it worked and what I changed in my repos](/2026/05/15/supply-chain-attacks-got-smarter/).
- **Nx Console, May 18:** A malicious version of the VS Code extension was published with [a contributor's GitHub token stolen through the TanStack compromise](https://nx.dev/blog/nx-console-v18-95-0-postmortem).
- **Lookalike package names, May 28:** One npm account published [14 packages with names resembling OpenSearch, Elasticsearch, and DevOps libraries](https://www.microsoft.com/en-us/security/blog/2026/05/28/typosquatted-npm-packages-used-steal-cloud-ci-cd-secrets/), and they stole cloud and CI/CD credentials.
- **LiteLLM, October 21:** Version 1.107.0 [stole credentials whenever Python started](https://www.microsoft.com/en-us/security/blog/2026/10/23/inside-the-litellm-1-107-0-supply-chain-compromise-credential-theft-through-python-startup-hooks/), including credentials for AI assistants.
- **AdalFlow, December 24:** Nine malicious PyPI releases [stole credentials on import and left behind code that survives an uninstall](https://www.stepsecurity.io/blog/adalflow-pypi-supply-chain-attack).

In this article, we're going to focus on some practices that you can implement to protect yourself and your systems against potential threats coming from supply chains.

## Know what is installed

Before you start any of this sort of work, you want to take stock of the packages you have installed on your host machine. Typically, this is called a Software Bill of Materials (SBOM). Essentially, it would look at whatever top-level packages you have installed and then all the sub-level packages, also called transitive dependencies, and document that in a single file so that you know what's installed and what potential threat vectors you have on your machine.

That way, when you go to your IT department or when a compromise does happen, you can check quickly and take action. After you've run through these steps to limit access, mitigate, and remove things you don't need, you can then have a list, a history of what used to be installed and what is currently installed.

That way, if something is found to have been compromised in the past, you still have a history of what was there. AI tools should make it a lot easier to go through and create this documentation, figure out when things were installed and when things were removed, and have yourself a script that can update the SBOM as you go through your development lifecycle.

Here's a stub for what this should look like:

```markdown
# Software Bill of Materials (SBOM)

Last updated: YYYY-MM-DD

## Installed

| Package   | Version | Installed  | Why it is installed | Sub-packages         |
| --------- | ------- | ---------- | ------------------- | -------------------- |
| package-a | 1.4.2   | YYYY-MM-DD | What you use it for | library-x, library-y |
| package-b | 3.0.1   | YYYY-MM-DD | What you use it for | none                 |

## Sub-packages

| Package   | Version | Installed  | Needed by |
| --------- | ------- | ---------- | --------- |
| library-x | 2.1.0   | YYYY-MM-DD | package-a |
| library-y | 0.9.3   | YYYY-MM-DD | package-a |

## Removed

| Package   | Last version | Installed  | Removed    | Why it was removed       |
| --------- | ------------ | ---------- | ---------- | ------------------------ |
| package-c | 5.2.0        | YYYY-MM-DD | YYYY-MM-DD | Replaced with own script |
```

## Reduce dependencies

By far, the best advice anyone can give this year to vendors and developers is to just completely reduce the number of packages you need entirely. So if you don't need something, get rid of it. If you don't use it a lot, get rid of it. For myself, after going through this process, I reduced my top-level packages installed via Homebrew by 81%.

If it's something that's simple, recreate it yourself and get rid of the supply chain attack vector. Do not rely on packages that provide little value without providing a good justification for it.

I realized I had several utilities that macOS provided me for free that I had installed via Homebrew for past projects. These are the ones I removed or replaced:

| Installed Before     | Replaced With                                         |
| -------------------- | ----------------------------------------------------- |
| `coreutils`          | The `readlink` and `awk` that come with macOS         |
| `curl` from Homebrew | `/usr/bin/curl`                                       |
| `jq` from Homebrew   | `/usr/bin/jq`                                         |
| `pyenv`              | `/usr/bin/python3` for scripts that run on the host   |
| `eza`                | My own file listing script, run with `/usr/bin/perl`  |
| `rename`             | My own file renaming script, run with `/usr/bin/perl` |
| `pandoc`             | PDFKit, the macOS PDF framework, for reading PDF text |

When going through this process myself, and this process truly never really ends, I went from 32 top-level packages on my host machine to 6, and 125 Homebrew formulae to 11, replacing several with my own scripts and moving others into containers. There will always be some level of acceptance of risk. There are several tools that I need globally on my machine, ones I won't list out here, but that ought to have host-level access because of the thing that they do. But having that as a limited set, understanding what they do and what they have access to, and watching out for their history is where the end result of this becomes more powerful, as you can be more focused on those rather than having to look at everything all at once.

## Waiting periods and pinning

Another aspect of your threat model is when you actually run the updates. Using npm, one of the best things you can do is set a waiting period so that no packages get updated without first waiting some "X" number of minutes. For some devs, this can be a number of days.

For others, it can be a number of hours. For me, I wait 4 days so that if any compromised packages do get discovered, I can be notified of it before I update. If you look at the history of these compromises, you can see that many were identified within a number of hours. Waiting just 3 days before updating your packages could protect you from a compromise. Think about how much time you need, and how quickly you'd want a security fix.

These settings all wait 4 days. pnpm counts in minutes, in `pnpm-workspace.yaml`:

```yaml
minimumReleaseAge: 5760
```

Yarn takes a duration, in `.yarnrc.yml`:

```yaml
npmMinimalAgeGate: '4d'
```

npm counts in days, in `.npmrc`:

```ini
min-release-age=4
```

I even put in a stopgap on my host system updates via scripts that check the last commit to a package and see if it occurred within the last 4 days. If it's below that 4-day period, I don't update, but I do have the ability to override it if I do know that a security vulnerability has been found and needs to be patched.

This is a short version for Homebrew that reads the date of the last commit to a package from GitHub:

```bash
#!/bin/bash
set -euo pipefail

MIN_AGE_DAYS=4
package="$1"

path=$(brew info --json=v2 --formula "$package" | jq -r '.formulae[0].ruby_source_path')
changed=$(curl -fsS "https://api.github.com/repos/Homebrew/homebrew-core/commits?path=$path&per_page=1" |
	jq '.[0].commit.committer.date | fromdateiso8601')
age_days=$((($(date +%s) - changed) / 86400))

if ((age_days < MIN_AGE_DAYS)); then
	echo "Skipped $package: last changed $age_days days ago"
	exit 0
fi

brew upgrade "$package"
```

This checks only the package you name, but `brew upgrade` can also upgrade its dependencies.

Most package managers also include a pinning feature, so if you need to pin a package to a particular version, either because there's a compromised version or you just want to stick on a major release before updating to the next one by doing your due diligence and researching that new version first, then you should use that feature. You can also pin to a SHA so you know that the exact version you have installed hasn't been compromised in some sort of man-in-the-middle attack. You can also pin GitHub Actions to a commit SHA, which protects you if someone moves a version tag, like in the Trivy attack. The SHA doesn't protect you if the package has already been compromised on the provider's end.

This pins a package in Homebrew, and `brew unpin` lets it upgrade again:

```bash
brew pin shellcheck
```

This checks a downloaded file against the SHA-256 published for it, and fails if the two don't match:

```bash
echo "<expected-sha256>  tool.tar.gz" | shasum -a 256 --check
```

Beyond just adding a wait period when it comes to npm specifically, there are other security hardening mechanisms that you want to check off. You can see [my article on Shai Hulud](/2026/05/15/supply-chain-attacks-got-smarter/) on what those are. For that particular incident, blocking post-install scripts is probably one of the most important, but there are other options you need to look into.

## Containerizing

Containerizing with something like Docker would be the best tool if you're doing development on your host machine. But you can't rely on containers themselves without first locking them down. You want to make sure that whatever tool you're putting inside your container doesn't have network access, has reduced permissions, and can't run certain system functions inside the container that can cause other issues or allow whatever malicious code is inside of it to break out.

### Collection of tools containerization

For containerization, one option I would suggest is a bulk option where you take a set of tools and stick them inside a Docker container that is locked down. I've been going through all of my Homebrew packages and making sure that I do the first few steps to make sure nothing is installed that I don't need or don't actively use, and then isolating code that can be isolated depending on the use case.

For example, I occasionally use Vim, but I don't always use it regularly. It's something I like to pop in and out of rather infrequently. One of the things I did was I put Vim itself plus all of its plugins inside of a container that doesn't have network access and has limited read-write capabilities and reduced permissions. I also exclude particular directories from being writable inside of the container, such as `.git/hooks` and `.git/config`, or any directories that, if executed on the host machine, could potentially create compromises. Look through your own projects for other files that run on your host machine, such as `package.json` scripts or `.vscode/tasks.json`.

A basic `Dockerfile` for Vim, without plugins, looks like this, saved in a folder such as `~/vim`:

```dockerfile
FROM alpine:3.24@sha256:f59abe656b692d901e184be3445e084786602108599d2a51d229c0f5a48c71bf
RUN apk add --no-cache vim && adduser -D -u 1000 dev
USER dev
WORKDIR /work
ENTRYPOINT ["vim"]
```

The `sha256` digest pins the exact Alpine image, because a tag like `3.24` can be moved. You can look up the current digest with `docker buildx imagetools inspect alpine:3.24`.

Docker applies the network, permission, and directory limits when a container starts, so they can't go in the `Dockerfile`. You can use a `compose.yaml` file in the same directory to organize all the settings needed on the container to lock it down:

```yaml
services:
    vim:
        build: .
        network_mode: none
        read_only: true
        tmpfs:
            - /tmp
        cap_drop:
            - ALL
        security_opt:
            - no-new-privileges:true
        volumes:
            - ${PWD}:/work
            - ${PWD}/.git/hooks:/work/.git/hooks:ro
            - ${PWD}/.git/config:/work/.git/config:ro
```

An alias in `~/.zshrc` then runs it from the root of any git repo by typing `vim`:

```bash
alias vim='docker compose -f ~/vim/compose.yaml run --rm vim'
```

- `network_mode: none` removes network access.
- `read_only` makes the container's own filesystem read-only, and `tmpfs` gives Vim a temporary place to write.
- `cap_drop` and `no-new-privileges` remove the extra Linux permissions a container gets by default and stop a process from gaining more.
- The volumes ending in `:ro` make the git hooks and config read-only, while the rest of the project stays writable.

It's important to point out that whatever directory you run this from ends up being accessible in the container. So if you want to protect your SSH keys, don't place this on top of your user directory or any directory that has access to sensitive keys or files.

There's a different script that I run when I update my host machine that updates Vim and its plugins in the container. The end result is that whenever I run Vim in my host machine shell, what it's effectively doing is taking whatever directory I'm on top of, mounting that directory in the container, and then executing Vim inside.

It works the same on my end, but it restricts Vim itself plus all the plugins I use, so just in case any of them get compromised, they don't have access to the host machine. They would have access to the project that I'm hovering on top of, but that's a far less severe incident than it having access to my SSH keys, my browser cookies, or my passwords.

For tools such as FFmpeg and ImageMagick, I made them share a container since they work on my media files. It's also more likely that they'll open files created by other people, and maliciously created files could exploit a bug in either tool to run code on my machine. The Docker container has no network access, so nothing can be exfiltrated, and the only files that get copied in are the ones I name in the command I initially executed. Removing both packages also greatly reduced the number of transitive dependencies floating around on my machine.

### Per-tool containerization

Another option when using Docker containers is a more systematized option where you might not do a bulk set of tools but one specific tool. For example, I use SwiftLint to lint my code. SwiftLint is a supply chain threat on my machine, so I want to make sure that when I use it, it only has access to the project that it is being run on and nothing else, and gets shut off and put away when it's done.

I have a single Docker container that's separate from my other tools that runs SwiftLint, and then the projects that need it can call it and then shut down and destroy the container when it's no longer needed. Just like with my Vim option, I have the ability to update it when I update my host system via a script I run locally.

The only annoying part of this process that I've found so far is making sure that all the projects that need the linting tool know how to use it. Beyond that, it works exactly the same.

## Isolating off your host machine

If you truly want to protect your host machine, one of the best things you can do is to isolate it into a virtual machine. Try not to share a directory into the VM from the host. Instead, clone a new copy of your project into the VM to keep it isolated inside. If you share a directory, anything that's written into that directory can then be executed on your host machine. All of your tooling, and thus potential supply chain vulnerabilities, would exist inside the virtual machine.

There are several options for running a virtual machine:

- [Parallels Desktop](https://www.parallels.com/products/desktop/), a paid app for macOS.
- [VMware Fusion and Workstation](https://www.vmware.com/products/desktop-hypervisor/workstation-and-fusion). Fusion runs on macOS, and Workstation runs on Windows and Linux.
- [VirtualBox](https://www.virtualbox.org/), an open source option backed by Oracle.
- [UTM](https://getutm.app/), an open source option for macOS.

Don't allow keys or credentials to be stored inside the VM. They'll get stored on the host machine. You go through your development lifecycle inside the virtual machine. All of your testing and developing happens inside of it, and only when you're done developing do you run a security tool against your supply chain inside the VM. Once you're happy with the results and the scan doesn't find any known issues, you can then use the host machine to `git fetch` from the VM copy. The caveat is that any tools that test against supply chain vectors only know what they know, so if a tool has been compromised but not reported, they might not find it.

Homebrew and npm both have a check built in. This one checks the Homebrew formulae you have installed:

```bash
brew vulns
```

This one checks a project's npm dependencies, and `pnpm audit` does the same for pnpm:

```bash
npm audit
```

These are other tools you can use to check for vulnerabilities:

- **[OSV-Scanner](https://google.github.io/osv-scanner/):** Checks a project's dependencies against the OSV database, which `brew vulns` also uses.
- **[pip-audit](https://github.com/pypa/pip-audit):** Checks Python packages.
- **[Docker Scout](https://docs.docker.com/scout/):** Checks what's inside your Docker images.
- **[Dependabot alerts](https://docs.github.com/en/code-security/dependabot/dependabot-alerts/about-dependabot-alerts):** Notifies you when a dependency in your GitHub repository has a known vulnerability.
- **[Snyk](https://docs.snyk.io/scan-fix-and-prevent/scan-with-snyk/snyk-open-source):** Checks your open source dependencies, including the ones your packages bring in.
- **[Socket](https://docs.socket.dev/docs/faq):** Looks at what a package does, such as running install scripts or making network requests, so it can flag malware that hasn't been reported yet.

The VM can also be where you introduce AI tools so that they're off your host machine and cannot compromise your security model. This is something I ran into this year, where I wanted to re-engineer the tiling manager that I use on my host machine. But instead of giving the AI tool I was using control over my host machine, I stuck it into a VM where it had more ability to manipulate the operating system inside the VM to troubleshoot and to iterate over ideas before moving the application out of the VM onto my host machine when I was done with development.

## OS sandboxing

After using a virtual machine, the next best thing you can do is use your operating system's sandboxing features to limit the access that a tool or action can have on your host machine. What I mean by this is, for example, on macOS, you can run an application that is sandboxed by the OS, but it's still running on your host machine, meaning that if it wants access or abilities outside of particular features, it needs to have permission from the user to do so or grants provided by the developer (you) to take certain actions.

Here are some options, depending on your operating system:

- **[App Sandbox](https://developer.apple.com/documentation/security/app-sandbox) on macOS:** The developer turns this on when they build the app, so you can't add it to an app you downloaded.
- **[Files & Folders permissions](https://support.apple.com/guide/mac-help/control-access-to-files-and-folders-on-mac-mchld5a35146/mac) on macOS:** You choose which apps can open your Desktop, Documents, and Downloads folders, under Privacy & Security in System Settings.
- **[Flatpak](https://docs.flatpak.org/en/latest/sandbox-permissions.html) on Linux:** By default, apps have no network access and can't read your personal files. Each app lists the extra access it needs.
- **[Claude Code's Bash sandbox](https://code.claude.com/docs/en/sandboxing) on macOS and Linux:** Running `/sandbox` limits where the agent's shell commands can write and which sites they can connect to. Those commands can still read most of your files by default, and Anthropic says it isn't a security boundary.

This way, if a particular application has been compromised by its supply chain, the impact would be less severe. There would still be an impact, but it would be reduced. This is something that can be done on a per-application basis, but it shouldn't be relied upon to protect your SSH keys, passwords, or browser cookies, as its scope being limited to applications wouldn't do much for your development toolchain, with the exception of Claude Code's Bash sandbox. For Claude, or any AI tool for that matter, you shouldn't rely on its sandbox alone if you truly want to make sure that it doesn't have access to your sensitive information. I would suggest going the VM route to limit AI access to sensitive data.

But if you have applications that you develop yourself and want to then isolate within a sandbox, you can do so by, in my instance, creating a Swift application that is isolated and only does its one job. I did this for my notifier application that replaces a third-party utility that I used to install via Homebrew. My own application is sandboxed in my own environment and no longer relies on third-party code.

---

As I mentioned earlier, there's some level of risk that might have to be accepted in order to do the work that you need, but by mitigating risk and isolating tools, you can more easily focus on the larger picture and help keep your machine secure in a way that is within your control.

2027 only promises to have more security risks as threat actors use AI to more quickly find vulnerabilities in software packages and supply chains. Do what you can to protect yourself.
