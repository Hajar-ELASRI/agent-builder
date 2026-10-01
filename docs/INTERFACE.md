# Interface conventions

The product workflow is: configure an agent, test a free-form prompt, inspect the JSON response, and review previous executions.

## Visual system

`frontend/src/styles.css` defines shared CSS variables for the canvas, surfaces, text, borders, action colors, and statuses. The interface uses a light workbench with compact typography and a dark JSON inspector. Segoe UI is available locally on Windows, so the interface does not require external font requests. `components/Icon.jsx` provides a consistent SVG icon set.

Use primary buttons for the main action in a workflow, secondary buttons for alternatives, and destructive styling only for removal. Navigation groups separate workspace management from reusable capabilities. Agent status is labelled "Configured" because a saved configuration does not prove that model credentials or external services are available.

## Agent configuration

New agents start with a generic `request` input and `{request}` prompt template. The main form emphasizes instructions and the JSON output contract. Input schemas and prompt templates remain under Advanced configuration for API clients that send structured inputs. Existing agent configurations are retained when editing.

The builder includes an output preview and an unsaved-change indicator. Required-field validation focuses the first invalid control and opens advanced fields when those fields need attention. Form section order follows the same sequence visually and in the DOM.

## JSON inspection

`components/JsonViewer.jsx` is shared by the playground and execution history. It formats JSON, highlights tokens through React text nodes, copies responses, and exposes a native JSON download link. Blob URLs are revoked when the content changes or the component unmounts. JSON content is never inserted as raw HTML.

## Responsive behavior and verification

The sidebar becomes horizontal navigation on small screens. Metrics wrap to two columns; playground panels and payload inspectors stack. Controls retain labels, keyboard focus, and reduced-motion support. Destructive actions use the existing keyboard-accessible confirmation dialog.

Verify changes with `npm test` and `npm run build` in `frontend`. Browser checks should include required-field feedback, agent search, advanced configuration, JSON inspection, desktop layout, and mobile layout. Existing saved agents and run history can be used for UI checks without making additional model requests.
