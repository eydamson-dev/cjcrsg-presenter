<script lang="ts">
    import type { SettingsTabs } from "../../../types/Tabs"
    import { activePage, activeProfile, focusMode, profiles, settingsTab } from "../../stores"
    import { mainSettingsTabs, settingsTabs } from "../../values/tabs"
    import { clone } from "../helpers/array"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import Button from "../inputs/Button.svelte"

    let activeTabs: SettingsTabs[] = []
    $: profile = $profiles[$activeProfile || ""]
    $: if (profile) activeTabs = clone(settingsTabs).filter((tabId) => profile.access.settings?.[tabId] !== "none")
    else activeTabs = clone(settingsTabs)

    function keydown(e: KeyboardEvent) {
        if (e.target?.closest?.(".edit") || e.ctrlKey || e.metaKey) return

        let nextTab = -1
        let currentTabIndex = activeTabs.findIndex((tab) => tab === $settingsTab)

        if (e.key === "ArrowDown") {
            e.preventDefault()

            nextTab = Math.min(activeTabs.length - 1, currentTabIndex + 1)

            if ((currentTabIndex + 1 >= activeTabs.length || $settingsTab === "profiles") && !activeTabs.includes("profiles")) {
                settingsTab.set("profiles")
                return
            }
        } else if (e.key === "ArrowUp") {
            e.preventDefault()

            nextTab = Math.max(0, currentTabIndex - 1)
        }

        if (nextTab < 0) return
        settingsTab.set(activeTabs[nextTab] || "profiles")
    }
</script>

<svelte:window on:keydown={keydown} />

{#if $focusMode}
    <Button on:click={() => activePage.set("show")} center dark>
        <Icon id="back" right />
        <T id="actions.back" />
    </Button>
{/if}

<div class="main">
    {#each activeTabs as tab, i}
        {#if !mainSettingsTabs.includes(tab) && (i === 0 || mainSettingsTabs.includes(activeTabs[i - 1]))}
            <p class="group"><T id="settings.advanced" /></p>
        {/if}
        <Button id="button" on:click={() => settingsTab.set(tab)} active={$settingsTab === tab} bold={false}>
            <Icon id={tab} right white={$settingsTab === tab} />
            <p style="margin: 5px;"><T id="settings.{tab}" /></p>
        </Button>
    {/each}
</div>

<style>
    .main {
        display: flex;
        flex-direction: column;
        height: 100%;
        overflow: auto;
    }

    .main :global(#button) {
        padding: 0.3em 0.8em;
        width: 100%;
    }

    .group {
        flex-shrink: 0;
        padding: 14px 14px 5px;

        font-size: 0.8em;
        opacity: 0.7;
    }

    .main :global(button:nth-child(even)) {
        background-color: rgb(0 0 20 / 0.08);
    }

    .main :global(button.active) {
        background-color: var(--primary-darker);
    }
</style>
