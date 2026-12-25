<script lang="ts">
    import { onMount } from "svelte"
    import { activePopup, activeProfile, quickSearchActive, shows, special } from "../../stores"
    import Icon from "../helpers/Icon.svelte"
    import T from "../helpers/T.svelte"
    import Link from "../inputs/Link.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import CreateService from "../service/CreateService.svelte"
    import { canChangeServices, openService } from "../service/openService"
    import Center from "../system/Center.svelte"
    import { getVOTD } from "./votd"

    $: canCreateService = [$activeProfile] && canChangeServices()

    let links: string[] = []
    function extractLinksAndCleanText(text: string) {
        links = []

        // extract and remove links from <a> tags
        const textWithoutATags = text.replace(/<a\s[^>]*href=["'](https?:\/\/[^"']+)["'][^>]*>.*?<\/a>/gi, (_match, url) => {
            links.push(url)
            return ""
        })
        // extract and remove raw links from plain text
        const finalText = textWithoutATags.replace(/https?:\/\/[^\s<>"']+/gi, (url) => {
            links.push(url)
            return ""
        })

        return finalText.replaceAll("\n", "<br>").replace(/\s+/g, " ").trim()
    }

    let votd: string = ""
    onMount(async () => {
        if ($special.splashText) return
        votd = await getVOTD()
    })
</script>

<Center class="context #splash" style="justify-content: safe center;">
    <img class="logo" src="./import-logos/cjcrsg.webp" alt="CJCRSG logo" draggable={false} />
    <h1>CJCRSG Presenter</h1>

    {#if !$openService}
        {#if canCreateService}
            <CreateService />
        {/if}
    {:else if !$openService.isReadOnly}
        <!-- the service on the left has no open item -->
        <p class="next"><T id="start.add_items" /></p>
        <MaterialButton variant="contained" icon="add" title="tooltip.show" style="margin-top: 14px;padding: 9px 18px;" on:click={() => activePopup.set("show")}>
            <T id="new.show" />
        </MaterialButton>
    {/if}

    {#if $special.splashText}
        <p style="padding-top: 18px">
            {@html extractLinksAndCleanText($special.splashText)}
            <span class="links" style="display: flex;flex-direction: column;align-items: center;">
                {#each links as link}
                    <Link url={link}>
                        {link.replace(/^(https?:\/\/)/, "")}
                        <Icon id="launch" white />
                    </Link>
                {/each}
            </span>
        </p>
    {:else if Object.keys($shows).length < 20}
        <!-- shows up for new users (can be found in "About" menu) -->
        <p style="padding-top: 18px">
            <Link url="https://freeshow.app/docs">
                <T id="main.docs" />
                <Icon id="launch" white />
            </Link>
        </p>
    {:else if votd}
        <p class="votd" style="padding-top: 18px" data-title="Verse of the Day [votd.org]">
            <Link url="https://votd.org/">
                {votd}
            </Link>
        </p>
    {/if}

    <span class="search">
        <MaterialButton icon="search" title="main.quick_search" style="padding: 8px 12px;" on:click={() => quickSearchActive.set(true)}>
            <T id="main.quick_search" />
        </MaterialButton>
    </span>
</Center>

<style>
    .logo {
        height: 64px;
        margin-bottom: 8px;
    }

    h1 {
        font-size: 2em;
        overflow: initial;
        white-space: normal;
        text-align: center;
    }

    p {
        overflow: initial;
    }

    .next {
        padding: 14px 10px 0;
        max-width: 460px;
        white-space: normal;
    }

    .search {
        padding-top: 8px;
    }

    .votd {
        padding: 0 10px;
        max-width: 580px;
        white-space: normal;
        text-align: left;
        font-style: italic;
        font-size: 0.9em;
    }
    .votd :global(a) {
        text-decoration: none;
    }

    @media screen and (max-height: 700px) {
        .logo {
            display: none;
        }
    }
    @media screen and (max-height: 500px) {
        h1 {
            font-size: 1.6em;
        }
    }
</style>
