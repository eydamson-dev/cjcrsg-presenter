<script lang="ts">
    import { createEventDispatcher, onDestroy, tick } from "svelte"
    import { customScriptureBooks, dictionary, scriptures, scriptureSettings } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import Loader from "../../main/Loader.svelte"
    import { canAddToService } from "../../service/openService"
    import { addPlacesToService, openBibleId } from "../openBible"
    import type { ChatMessage } from "./bibleChats"
    import PlaceCard from "./PlaceCard.svelte"
    import { getSentence, type PlaceCards, readCards } from "./placeCards"

    export let message: ChatMessage

    const dispatch = createEventDispatcher<{ ready: HTMLElement }>()
    let answerElem: HTMLElement | undefined
    let isReady = false

    let cards: PlaceCards | null = null

    // the verses of a long chat are only read when they come into view, because a Bible from the internet is asked for each of them
    let isSeen = false
    function whenSeen(elem: HTMLElement) {
        const observer = new IntersectionObserver((entries) => {
            if (!entries.some((a) => a.isIntersecting)) return
            isSeen = true
            observer.disconnect()
        })
        observer.observe(elem)
        return { destroy: () => observer.disconnect() }
    }

    $: key = JSON.stringify([$openBibleId, $customScriptureBooks[$openBibleId], $scriptureSettings.referenceDivider])
    $: if (isSeen) read(key)

    let latest = 0
    async function read(_key: string) {
        const readId = ++latest
        // a card should never show the words of the Bible that was open before
        cards = null
        const places = message.places || []
        const result: PlaceCards = places.length ? await readCards($openBibleId, places, { names: $customScriptureBooks[$openBibleId], divider: $scriptureSettings.referenceDivider || ":" }) : { found: [], error: "" }
        if (readId !== latest) return
        cards = result

        if (isReady) return
        isReady = true
        await tick()
        if (answerElem) dispatch("ready", answerElem)
    }
    onDestroy(() => {
        latest++
        if (addedTimeout) clearTimeout(addedTimeout)
    })

    // long enough to see it, and to not add them again with a double click
    const ADDED_TIME = 1000
    let isAdded = false
    let addedTimeout: NodeJS.Timeout | null = null
    async function addAll() {
        const list = cards?.found.map((a) => a.refs) || []
        if (isAdded || (await addPlacesToService(list)) < list.length) return
        isAdded = true
        addedTimeout = setTimeout(() => (isAdded = false), ADDED_TIME)
    }

    function getText({ found, error }: PlaceCards, _updater: any) {
        const sentence = error ? null : getSentence(message, found.length)
        return sentence ? translateText(sentence, null, [String(found.length)]) : message.text
    }
</script>

<div class="answer" bind:this={answerElem} use:whenSeen>
    {#if !cards}
        <div class="loading"><Loader size={0.6} /></div>
    {:else}
        {@const text = getText(cards, $dictionary)}
        {#if text}
            <p class="sentence" dir="auto">{text}</p>
        {/if}

        {#each cards.found as found}
            <PlaceCard {found} />
        {/each}

        {#if cards.found.length > 1}
            <!-- a button that is off has no title -->
            <span data-title={$canAddToService ? "" : translateText("bible.no_service", $dictionary)}>
                <MaterialButton variant="contained" icon={isAdded ? "check" : "add"} style="width: 100%;white-space: normal;" disabled={!$canAddToService} on:click={addAll}>
                    {translateText("bible.add_all", $dictionary, [String(cards.found.length)])}
                </MaterialButton>
            </span>
        {/if}

        {#if cards.error}
            <p class="error"><T id={cards.error === "missing" ? "error.bible" : $scriptures[$openBibleId]?.api ? "error.bible_api" : "error.load"} /></p>
            <MaterialButton variant="outlined" icon="refresh" style="align-self: flex-start;padding: 6px 14px;" on:click={() => read(key)}>
                <T id="bible.try_again" />
            </MaterialButton>
        {/if}
    {/if}
</div>

<style>
    .answer {
        scroll-margin-top: 12px;

        display: flex;
        flex-direction: column;
        gap: 10px;
    }

    .loading {
        /* a Bible on this computer is read right away */
        animation: appear 0.2s 0.3s both;
    }
    @keyframes appear {
        from {
            opacity: 0;
        }
    }

    .sentence,
    .error {
        font-size: 0.95em;
        line-height: 1.45;
        white-space: normal;
        overflow-wrap: anywhere;
    }
    .error {
        opacity: 0.8;
    }
</style>
