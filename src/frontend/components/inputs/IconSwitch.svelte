<script lang="ts">
    import { dictionary } from "../../stores"
    import { translateText } from "../../utils/language"
    import Icon from "../helpers/Icon.svelte"

    export let id: string
    export let isOn: boolean
    export let title: string
    // names in customIcons
    export let iconOff: string
    export let iconOn: string
</script>

<button {id} class="iconSwitch" class:isOn role="switch" aria-checked={isOn} aria-label={translateText(title, $dictionary)} data-title={translateText(title, $dictionary)} on:click>
    <span class="knob"></span>
    <span class="side off"><Icon id={iconOff} custom white /></span>
    <span class="side on"><Icon id={iconOn} custom white /></span>
</button>

<style>
    .iconSwitch {
        position: relative;
        display: flex;
        flex-shrink: 0;
        width: 62px;
        height: 26px;

        /* darkens the color behind it, whatever that is */
        background-color: rgb(0 0 0 / 0.45);
        border: 1px solid rgb(255 255 255 / 0.55);
        border-radius: 13px;
        cursor: pointer;
    }
    .knob {
        position: absolute;
        top: 1px;
        inset-inline-start: 1px;
        width: 30px;
        height: 22px;

        background-color: white;
        border-radius: 11px;
        transition: inset-inline-start 0.15s;
    }
    .isOn .knob {
        inset-inline-start: 29px;
    }
    .side {
        position: relative;
        display: flex;
        flex: 1;
        align-items: center;
        justify-content: center;
        color: rgb(255 255 255 / 0.6);
    }
    .iconSwitch:not(.isOn) .off,
    .iconSwitch.isOn .on {
        color: #161c33;
    }
</style>
