// Songs and presentations are told apart in one file only: src/frontend/components/library/kinds.ts
// This runs on our own folders, not on the ones from FreeShow (see "lint:library" in package.json).

const KIND = "/^(song|presentation)$/"
const NAME = "/^(category|categoryId|icon|activeSubTab|openedCategory)$/"

/** A value like "show.category", "show?.category" or "category", on one side of a comparison. */
const isNamed = (side, name) => `:matches([${side}.name=${name}], [${side}.property.name=${name}], [${side}.expression.property.name=${name}])`
const compares = (name, value) => `BinaryExpression[operator=/^[!=]==?$/]:matches(${isNamed("left", name)}[right.value=${value}], ${isNamed("right", name)}[left.value=${value}])`

const rule = (selector, use) => ({ selector, message: `This decides if it's a song or a presentation. Use ${use} from "components/library/kinds.ts".` })

module.exports = {
    root: true,
    env: { browser: true, es2021: true },
    parser: "@typescript-eslint/parser",
    parserOptions: { ecmaVersion: 2021, sourceType: "module" },
    plugins: ["svelte3"],
    settings: { "svelte3/typescript": () => require("typescript"), "svelte3/ignore-styles": () => true },
    // comments that turn off a rule of the other configs
    noInlineConfig: true,
    rules: {
        "no-restricted-syntax": [
            "error",
            rule(compares(NAME, KIND), "getItemKind() or getCategoryKind()"),
            rule(`SwitchStatement${isNamed("discriminant", NAME)} > SwitchCase[test.value=${KIND}]`, "getItemKind() or getCategoryKind()"),
            rule(compares("/^editor$/", "/^(lyrics|slides)$/"), "getItemKind()"),
            rule("MemberExpression[property.name='editor']:matches([object.name='settings'], [object.property.name='settings'], [object.expression.property.name='settings'])", "getItemKind() or getKindSettings()"),
            rule("VariableDeclarator:matches([init.name='settings'], [init.property.name='settings'], [init.expression.property.name='settings']) > ObjectPattern > Property[key.name='editor']", "getItemKind()"),
            rule("Property[key.name='settings'] > ObjectExpression > Property[key.name='editor']", "getKindSettings()"),
            rule("MemberExpression[property.name='hasSongParts']", "getItemKind()")
        ]
    },
    overrides: [
        { files: ["*.svelte"], processor: "svelte3/svelte3" },
        { files: ["**/library/kinds.ts", "*.test.ts"], rules: { "no-restricted-syntax": "off" } }
    ]
}
