<script lang="ts">
    import { activePage, dictionary, language, projects, projectView, showRecentlyUsedProjects, special } from "../../stores"
    import { translateText } from "../../utils/language"
    import { history } from "../helpers/history"
    import { getProjectName } from "../helpers/historyHelpers"
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import MaterialTextInput from "../inputs/MaterialTextInput.svelte"
    import { suggestServiceName } from "./serviceName"

    const FOLDER = "/"

    $: existing = Object.values($projects).filter((a) => !a.deleted)
    // a default name chosen by the user goes first
    $: suggestion = $special.default_project_name
        ? getProjectName(FOLDER, $special)
        : suggestServiceName(
              translateText("start.sunday_service", $dictionary),
              existing.map((a) => a.name),
              new Date(),
              $language
          )

    let typedName: string | null = null

    function create() {
        const name = typedName?.trim() || suggestion

        // open the service instead of the list, it already has a name
        projectView.set(false)
        showRecentlyUsedProjects.set(false)
        activePage.set("show")

        history({ id: "UPDATE", newData: { replace: { parent: FOLDER, name } }, location: { page: "show", id: "project" } })
        typedName = null
    }

    function keydown(e: KeyboardEvent) {
        if (e.key === "Enter") create()
    }
</script>

<div class="create">
    <MaterialTextInput id="serviceName" label="start.service_name" value={typedName ?? suggestion} placeholder={suggestion} on:input={(e) => (typedName = e.detail)} on:keydown={keydown} />
    <MaterialButton variant="contained" icon="add" title="tooltip.project" style="width: 100%;justify-content: center;padding: 9px;" on:click={create}>
        <T id="start.create_service" />
    </MaterialButton>
</div>

{#if existing.length}
    <p class="openService"><T id="start.open_service" /></p>
{/if}

<style>
    .create {
        display: flex;
        flex-direction: column;
        gap: 10px;

        width: 400px;
        max-width: 90%;
        margin-top: 20px;
        text-align: start;
    }

    .openService {
        overflow: initial;
        white-space: normal;
        margin-top: 14px;
        font-size: 0.85em;
        opacity: 0.7;
    }
</style>
