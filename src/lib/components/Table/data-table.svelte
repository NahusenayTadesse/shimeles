<script lang="ts" generics="TData, TValue">
	import {
		type ColumnDef,
		getCoreRowModel,
		getPaginationRowModel,
		getSortedRowModel,
		type RowSelectionState,
		getFilteredRowModel,
		type PaginationState,
		type SortingState,
		type ColumnFiltersState,
		type VisibilityState,
		type ColumnSizingState,
		type GlobalFilterColumn
	} from '@tanstack/table-core';
	import TableExport from './table-export.svelte';
	import FacetFilter from './facet-filter.svelte';
	import DataTableSort from './data-table-sort.svelte';
	import RowGrip from './row-grip.svelte';
	import TableCharts from './table-charts.svelte';
	import { selectColumn } from '$lib/dashboard/columns';
	import { columnMemoryKey, readColumnVisibility, saveColumnVisibility } from './column-memory';

	import { Input } from '$lib/components/ui/input/index.js';

	import * as DropdownMenu from '$lib/components/ui/dropdown-menu/index.js';
	import { ScrollArea } from '$lib/components/ui/scroll-area/index.js';

	let {
		data,
		columns,
		search = true,
		class: className = '',
		fileName = 'File',
		selected = $bindable(),
		serverSide = false,
		total,
		emptyTitle = '',
		emptyMessage = '',
		emptyAction,
		caseScoped = false,
		selectable = false,
		excludeFilters = [],
		bulkActions,
		getRowId = undefined,
		rowHref = undefined,
		rowClass = undefined,
		summary = [],
		rememberColumns = true,
		reorder = undefined,
		charts = true,
		tabs = undefined
	}: DataTableProps<TData, TValue> = $props();
	import {
		createSvelteTable,
		FlexRender,
		renderComponent
	} from '$lib/components/ui/data-table/index.js';
	import * as Table from '$lib/components/ui/table/index.js';
	import { Button } from '$lib/components/ui/button/index.js';
	import {
		ChartColumnBig,
		ChevronDownIcon,
		Inbox,
		ListOrdered,
		Lock,
		SearchX,
		X
	} from '@lucide/svelte';
	import { phone } from '$lib/global.svelte';
	import { page } from '$app/state';
	import { goto } from '$app/navigation';
	import { tick, type Snippet } from 'svelte';

	let pagination = $state<PaginationState>({ pageIndex: 0, pageSize: data.length || 10 });
	let columnFilters = $state<ColumnFiltersState>([]);

	type DataTableProps<TData, TValue> = {
		columns: ColumnDef<TData, TValue>[];
		data: TData[];
		search?: boolean;
		class?: string;
		fileName?: string;
		selected?: TData[];
		/**
		 * The rows are one page of a server-filtered query, not the whole table.
		 * Turns off the in-browser paging controls and the row-count breakpoints,
		 * which would otherwise describe the page rather than the result set —
		 * the page supplies its own pagination and passes `total`.
		 */
		serverSide?: boolean;
		/** Result count to show. Defaults to the rows actually held. */
		total?: number;
		/** Heading for the empty state. Defaults to "No <fileName> yet". */
		emptyTitle?: string;
		/** Sentence under that heading. */
		emptyMessage?: string;
		/** A button for the empty state — usually the screen's own "Add" control. */
		emptyAction?: Snippet;
		/**
		 * This table shows case data, so an empty result may mean the user has
		 * not been assigned to a programme rather than that there is nothing to
		 * see. Set on the screens `pillarScope` applies to.
		 */
		caseScoped?: boolean;
		/**
		 * Prepends the tick-box column and shows the bulk bar.
		 *
		 * Opt-in per screen rather than always on: a column of checkboxes that
		 * nothing can act on is a control that does nothing, and every table in
		 * the dashboard would have grown one.
		 */
		selectable?: boolean;
		/**
		 * Column ids this screen already filters through its own `FilterBar`.
		 *
		 * Those bars narrow in SQL, against the whole table; these facets narrow
		 * in the browser, against what was fetched. Offering both for the same
		 * column would be two controls that look alike, disagree about their
		 * scope, and fight over the same question. The bar wins — it is the one
		 * that can see rows the page did not load.
		 */
		excludeFilters?: string[];
		/**
		 * What can be done to a selection, rendered in a bar above the table
		 * while anything is ticked. Receives the selected rows and a `clear`
		 * callback, so an action can empty the selection once it has run.
		 */
		bulkActions?: Snippet<[{ rows: TData[]; clear: () => void }]>;
		/**
		 * A row's identity. Without it a row is known by its position, so a selection cannot
		 * outlive the rows it was made on and is cleared whenever they change — otherwise the next
		 * page's first row would inherit the previous page's tick, and a bulk action would act on
		 * somebody nobody picked. With it, a ticked row stays ticked across pages and refreshes.
		 */
		getRowId?: (row: TData, index: number) => string;
		/**
		 * Where a row leads. The whole row (or phone card) then opens it; a click on a link,
		 * button or input inside the row still does its own thing, selecting text does nothing,
		 * and Ctrl/⌘-click opens a new tab. Keep the row's own link cell: it is the way there for
		 * the keyboard. Only for read-and-open lists — a table whose rows are edited in place
		 * would navigate away from somebody aiming at a control.
		 */
		rowHref?: (row: TData) => string | null | undefined;
		/** Classes for a row, from its data: a tint for a row that needs attention. */
		rowClass?: (row: TData) => string | null | undefined;
		/**
		 * Labelled figures under the rows, each a row of its own: the label across every column
		 * but the last, the figure in the last. `strong` for the one that matters. For one figure
		 * per column, give the columns a `footer` instead.
		 *
		 * Never a sum across currencies. A money figure here is one currency's total; a table
		 * holding birr and dollars gets one line per currency (`sumByCurrency`), or none.
		 */
		summary?: { label: string; value: string; strong?: boolean }[];
		/**
		 * Remember which columns this browser showed or hid. On by default; `false` for a table
		 * whose columns should always start from their defaults, or a string to share one memory
		 * between tables.
		 */
		rememberColumns?: boolean | string;
		/**
		 * The rows can be put in order by hand: a handle leads each row, dragged (mouse, pen or
		 * finger) or moved a place at a time with the arrow keys. The rows move as it is dragged,
		 * and on letting go this is called with every row's id (`getRowId`, which it needs) in the
		 * new order, to save. The new order stays on screen until the next `data` arrives; return
		 * `false` (or a promise of it) when the save failed, and the rows go back.
		 *
		 * Only the list's own order can be rearranged, so the handles are off while the table is
		 * sorted, searched or filtered. Client-side tables only.
		 */
		reorder?: (ids: string[]) => unknown;
		/**
		 * Offer a chart of the filter tallies above the table. On by default; it only appears
		 * where the table has something to filter by.
		 */
		charts?: boolean;
		/**
		 * A column offered as a row of tabs above the rows — "All 40 · Active 31 · Paused 6" —
		 * for the one a reader switches on most. It sets the same filter as that column's menu
		 * under Filter by, so the two always agree. Shown only where the column is filterable.
		 */
		tabs?: string;
	};

	let sorting = $state<SortingState>([]);
	let globalFilter = $state<GlobalFilterColumn>();

	/* ==========================================================================
	   Reordering by hand (`reorder`)

	   A drag rearranges the rows on screen as it goes: `moved` is the order
	   shown, kept against the `data` it was made from, so the next rows the page
	   hands in (the saved order) replace it.
	   ========================================================================== */

	/** The id of the handle column `reorder` adds. */
	const REORDER_ID = 'reorder';
	const canReorder = $derived(Boolean(reorder && getRowId) && !serverSide);
	// Raw: `from` is compared by identity with `data`, which a deep proxy would never equal.
	let moved = $state.raw<{ from: readonly TData[]; ids: string[] } | null>(null);
	let draggingId = $state<string | null>(null);
	const idOf = (row: TData, index: number) => getRowId?.(row, index) ?? String(index);
	const ordered = $derived.by<TData[]>(() => {
		if (!moved || moved.from !== data) return data;
		const byId = new Map(data.map((row, i) => [idOf(row, i), row]));
		const out = moved.ids.map((id) => byId.get(id)).filter((row) => row !== undefined);
		return out.length === data.length ? out : data;
	});

	/**
	 * Columns start hidden when they declare `meta.hidden`.
	 *
	 * A column can be worth filtering by without being worth a column of screen
	 * — an application's priority is already flagged on the name, but "show me
	 * the urgent ones" is a real question. Such a column carries an accessor and
	 * no cell, stays out of the table, and still appears in Filter by and in the
	 * Columns menu for anybody who does want to see it.
	 */
	const defaultVisibility = $derived<VisibilityState>(
		Object.fromEntries(
			columns
				.filter((column: any) => column.meta?.hidden)
				.map((column: any) => [column.id ?? column.accessorKey, false])
		)
	);
	// svelte-ignore state_referenced_locally
	let columnVisibility = $state<VisibilityState>(defaultVisibility);

	/** Where this browser remembers the columns; `null` for a table that does not. */
	const columnMemory = $derived(
		rememberColumns === false
			? null
			: typeof rememberColumns === 'string'
				? rememberColumns
				: columnMemoryKey(page.route?.id ?? page.url.pathname, columns)
	);
	/*
	 * Read back from an effect, so the server's render (which has no storage) and the first paint
	 * agree. A plain `let`, not state: it only stops the same table being re-read when its
	 * columns array is rebuilt with the same ids.
	 */
	let restoredMemory: string | null = null;
	$effect(() => {
		const key = columnMemory;
		if (key === restoredMemory) return;
		restoredMemory = key;
		if (key) columnVisibility = readColumnVisibility(key, defaultVisibility);
	});

	/*
	 * Rows known only by position start unselected whenever the rows change. Whether rows have
	 * ids, not which function gives them: an inline `getRowId={(r) => …}` is a new function on
	 * every render, and that must not wipe the selection.
	 */
	const keyedRows = $derived(Boolean(getRowId));
	let rowSelection = $derived.by<RowSelectionState>(() => {
		if (!keyedRows) void data;
		return {};
	});

	/* ==========================================================================
	   The empty state

	   Every table used to render the same bouncing frown and "Nothing found
	   here." for three quite different situations: a table with nothing in it,
	   a filter that matched nothing, and a pillar-scoped user who has not been
	   assigned to a programme and will see this on every case screen until an
	   administrator fixes it. The third is the worst — a new caseworker's first
	   impression of the system is an empty board that does not say why.

	   Filters are read off the URL rather than passed in: every server-filtered
	   screen puts them there (see `filter-bar.svelte`), so this needs no
	   plumbing at each of the ten call sites.
	   ========================================================================== */

	const urlFilters = $derived(
		[...page.url.searchParams.entries()].filter(([key, value]) => key !== 'page' && value !== '')
	);

	const filtered = $derived(
		urlFilters.length > 0 || Boolean(globalFilter) || columnFilters.length > 0
	);

	/** "Applications" → "applications", for a sentence. */
	const subject = $derived(fileName === 'File' ? 'records' : fileName.toLowerCase());

	/**
	 * `null` means "all pillars" (a super admin); an empty array means the user
	 * has been given no programme at all, which on a case screen is the whole
	 * explanation for an empty board.
	 */
	const noPillarAccess = $derived(
		caseScoped &&
			Array.isArray(page.data?.access?.pillarIds) &&
			page.data.access.pillarIds.length === 0
	);

	const emptyHeading = $derived(
		noPillarAccess
			? 'You have not been assigned to a programme yet'
			: filtered
				? 'No results for these filters'
				: emptyTitle || `No ${subject} yet`
	);

	const emptyBody = $derived(
		noPillarAccess
			? 'Case screens only show the programmes your account covers. An administrator can assign you one under System → Users & roles.'
			: filtered
				? 'Nothing here matches what you are filtering by. Clearing the filters brings the whole list back.'
				: emptyMessage
	);

	function clearFilters() {
		globalFilter = undefined;
		table.setGlobalFilter(undefined);
		columnFilters = [];
		if (urlFilters.length) goto(page.url.pathname);
	}

	/**
	 * Matches a scalar cell against the list of ticked values.
	 *
	 * TanStack's built-in `arrIncludesSome` is the other way round — it expects
	 * the *cell* to hold the array — and the default `includesString` would
	 * stringify the whole selection and substring-match it, so ticking "Draft"
	 * and "Live" would match neither.
	 */
	const facetFilter = (row: any, columnId: string, filterValue: unknown) => {
		if (!Array.isArray(filterValue) || filterValue.length === 0) return true;
		return filterValue.includes(String(row.getValue(columnId)));
	};

	/**
	 * The tick-box column is added here rather than by each screen, so
	 * `selectable` is the whole of what a page has to say. It goes first,
	 * before the running index.
	 */
	const allColumns = $derived.by<ColumnDef<TData, TValue>[]>(() => {
		const out = selectable ? [selectColumn as ColumnDef<TData, TValue>, ...columns] : columns;
		return canReorder ? [gripColumn() as ColumnDef<TData, TValue>, ...out] : out;
	});

	const table = createSvelteTable({
		get data() {
			return ordered;
		},
		get columns() {
			return allColumns;
		},
		defaultColumn: { filterFn: facetFilter, minSize: 64 },
		get getRowId() {
			return getRowId;
		},
		enableColumnResizing: true,
		columnResizeMode: 'onChange',
		onColumnSizingChange: (updater) => {
			columnSizing = typeof updater === 'function' ? updater(columnSizing) : updater;
		},
		state: {
			get columnSizing() {
				return columnSizing;
			},
			get pagination() {
				return pagination;
			},
			get sorting() {
				return sorting;
			},
			get columnFilters() {
				return columnFilters;
			},
			get columnVisibility() {
				return columnVisibility;
			},

			get globalFilter() {
				return globalFilter;
			},
			get rowSelection() {
				return rowSelection;
			}
		},
		onPaginationChange: (updater) => {
			if (typeof updater === 'function') {
				pagination = updater(pagination);
			} else {
				pagination = updater;
			}
		},
		onSortingChange: (updater) => {
			if (typeof updater === 'function') {
				sorting = updater(sorting);
			} else {
				sorting = updater;
			}
		},
		onColumnFiltersChange: (updater) => {
			if (typeof updater === 'function') {
				columnFilters = updater(columnFilters);
			} else {
				columnFilters = updater;
			}
		},
		onColumnVisibilityChange: (updater) => {
			if (typeof updater === 'function') {
				columnVisibility = updater(columnVisibility);
			} else {
				columnVisibility = updater;
			}
			if (columnMemory) saveColumnVisibility(columnMemory, columnVisibility, defaultVisibility);
		},
		onRowSelectionChange: (updater) => {
			if (typeof updater === 'function') {
				rowSelection = updater(rowSelection);
			} else {
				rowSelection = updater;
			}
		},

		getCoreRowModel: getCoreRowModel(),
		getPaginationRowModel: getPaginationRowModel(),
		getSortedRowModel: getSortedRowModel(),
		getFilteredRowModel: getFilteredRowModel()
	});

	const uniqueTableId = `table-${Math.random().toString(36).substring(2, 15)}`;

	/**
	 * Per-column filters, as a list of the values actually present.
	 *
	 * `columnFilters` has always been wired into the table below; until now
	 * nothing set it, so the only way to narrow a table was the global search
	 * box. Free-text boxes would have been the easy thing to put here and the
	 * wrong one — the values are already known, so the filter is a list to tick
	 * rather than something to spell correctly.
	 *
	 * Only for client-side tables. When the rows are one page of a server-side
	 * query, the distinct values are the page's, not the table's, and a filter
	 * built from them would quietly claim to be narrowing far more than it is —
	 * those screens filter through `FilterBar` against the whole table instead.
	 *
	 * A column with no accessor — the trailing Edit and Delete cells, the
	 * running index — has nothing to filter on, so TanStack reports
	 * `getCanFilter()` false for it and it never reaches this list.
	 */
	/** What a cell shows, when what it shows is text rather than a component. */
	function displayValue(row: any, column: any): string | null {
		const render = column.columnDef?.cell;
		if (typeof render !== 'function') return null;
		try {
			const cell = row.getAllCells().find((entry: any) => entry.column.id === column.id);
			if (!cell) return null;
			const out = render(cell.getContext());
			return typeof out === 'string' || typeof out === 'number' ? String(out) : null;
		} catch {
			// A cell renderer that needs more than a context is not a label source.
			return null;
		}
	}

	const facets = $derived.by(() => {
		if (serverSide) return [];

		return table
			.getAllColumns()
			.filter(
				(column) =>
					column.getCanFilter() && column.getCanHide() && !excludeFilters.includes(column.id)
			)
			.map((column) => {
				/*
				 * Two values per entry, and the difference matters.
				 *
				 * `value` is what the column stores and what the filter compares
				 * against. `label` is what the column *shows* — a group column
				 * holds `categoryId: 3` and renders "Care and companionship", and
				 * a filter offering "1, 2, 3" is a filter nobody can use. So the
				 * cell renderer is asked what this row looks like, and its answer
				 * is used when it is text. A cell that renders a component answers
				 * with an object, and that column falls back to its stored value
				 * rather than guessing.
				 *
				 * Counted, too. "Health 12" says whether a filter is worth applying
				 * before you apply it rather than after.
				 */
				const counts = new Map<string, number>();
				const labels = new Map<string, string>();

				for (const row of table.getPreFilteredRowModel().rows) {
					const raw = row.getValue(column.id);
					if (raw === null || raw === undefined || raw === '') continue;
					const key = String(raw);
					counts.set(key, (counts.get(key) ?? 0) + 1);
					if (!labels.has(key)) labels.set(key, displayValue(row, column) ?? key);
				}

				return {
					column,
					label: labelFor(column),
					values: [...counts.entries()]
						.map(([value, count]) => ({ value, count, label: labels.get(value) ?? value }))
						.sort((a, b) => a.label.localeCompare(b.label))
				};
			})
			.filter(
				(facet) =>
					// One distinct value filters nothing, and a column where every
					// row differs (a title, a slug) would be a list as long as the
					// table.
					facet.values.length > 1 &&
					facet.values.length <= 30 &&
					// A column of nothing but numbers is a measurement or a running
					// order, not a set of categories — "Order: 5" is a filter nobody
					// wants. Where a number really is a category it has a lookup
					// behind it, and the label resolution above has already turned
					// it into the word the table shows.
					facet.values.some((entry) => !/^-?\d+(\.\d+)?$/.test(entry.label.trim())) &&
					// And a column where no two rows share a value is an identifier
					// — a reference code, a title — not a category. Ticking one of
					// those selects a single row, which is what the search box is
					// for and what a filter should not pretend to be.
					facet.values.some((entry) => entry.count > 1)
			);
	});

	/**
	 * The narrowings in force, as chips.
	 *
	 * The same row the server-filtered screens grew, for the same reason: the
	 * controls themselves cannot say what is hidden, and a table showing four
	 * of forty rows looks exactly like a table with four rows in it.
	 */
	const activeFacets = $derived(
		facets.flatMap((facet) => {
			const selected = (facet.column.getFilterValue() as string[]) ?? [];
			return selected.map((value) => ({
				column: facet.column,
				value,
				// The chip says what the table says, not what the database stores.
				label: facet.values.find((entry) => entry.value === value)?.label ?? value
			}));
		})
	);

	function dropFacetValue(column: any, value: string) {
		const selected = (column.getFilterValue() as string[]) ?? [];
		const next = selected.filter((entry) => entry !== value);
		column.setFilterValue(next.length ? next : undefined);
	}

	/* ==========================================================================
	   The phone layout

	   Ten columns on a four-inch screen means dragging sideways to reach the
	   Edit button, and reading a row by scrolling back and forth between the
	   header and the value. So on a phone each row becomes a card: the first
	   real column is its heading, the rest are labelled underneath, and the
	   row's controls sit along the bottom where a thumb can reach them.

	   Which cells are which is decided by column id, and anything unrecognised
	   falls through to a labelled line — an unknown column shows up plainly
	   rather than disappearing.
	   ========================================================================== */

	const ACTION_COLUMNS = new Set(['edit', 'delete', 'open', 'view', 'actions', 'remove']);

	/**
	 * What to call a column, wherever its header row is not in front of you —
	 * on a phone card, or on a filter button.
	 *
	 * The column's own declared name first, then the header if it is plain
	 * text, and only then the key it is stored under. Reading the key is the
	 * last resort because it is the one that produces "Category Id" for a
	 * column every user knows as "Group".
	 */
	const labelFor = (column: any) => {
		const definition = column.columnDef;
		if (typeof definition.meta?.label === 'string') return definition.meta.label;
		if (typeof definition.header === 'string') return definition.header;
		return columnLabel(column.id);
	};

	const cardCells = (row: any) => {
		const cells = row.getVisibleCells();
		const grip = cells.find((cell: any) => cell.column.id === REORDER_ID);
		const select = cells.find((cell: any) => cell.column.id === 'select');
		const index = cells.find((cell: any) => cell.column.id === 'index');
		const actions = cells.filter((cell: any) => ACTION_COLUMNS.has(cell.column.id));
		const rest = cells.filter(
			(cell: any) =>
				cell.column.id !== REORDER_ID &&
				cell.column.id !== 'select' &&
				cell.column.id !== 'index' &&
				!ACTION_COLUMNS.has(cell.column.id)
		);
		return { grip, select, index, actions, heading: rest[0], fields: rest.slice(1) };
	};

	/** Column ids are camelCase keys; the dropdown wants them readable. */
	const columnLabel = (id: string) =>
		id.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/^./, (c) => c.toUpperCase());

	const resultCount = $derived(total ?? table.getFilteredRowModel().rows.length);

	/**
	 * In server mode the rows handed in are already one page, so the client
	 * page size has to follow them.
	 *
	 * `pageSize` is otherwise read once from the initial `data.length`, which is
	 * fine for a table that gets its rows in one go — the content screens remount
	 * this component on every change with `{#key rows}`. It is not fine when the
	 * same instance is handed a different page: land on a filtered result of
	 * three rows, clear the filter, and a stale page size of three would show
	 * three of the twenty-five that came back.
	 */
	$effect(() => {
		if (!serverSide) return;
		const size = data.length || 10;
		if (pagination.pageSize !== size) pagination = { pageIndex: 0, pageSize: size };
	});

	function getTableBreakpoints<T>(data: T[]): number[] {
		const totalItems = data.length;
		const step = 10;
		const breakpoints: number[] = [];

		for (let i = step; i < totalItems; i += step) {
			breakpoints.push(i);
		}

		if (totalItems > 0) {
			breakpoints.push(totalItems);
		}

		return breakpoints;
	}
	if (selected) {
		$effect(() => {
			const selectedRows = table.getSelectedRowModel().rows;

			// Extract the original data from those rows
			selected = selectedRows.map((row) => row.original);
		});
	}

	/* ==========================================================================
	   Widths

	   Two drags, because they answer two different questions. The divider
	   between two column headers widens the one column whose value is cut off
	   — "https://ww…" in a link column is the actual complaint, and making the
	   whole table wider never fixed it. The handle on the outer edge narrows
	   the table itself, which is what someone reading a five-column table on a
	   wide screen wants.

	   Both are remembered per screen and both reset on a double-click. They
	   are a convenience, so every storage call is wrapped: a private window or
	   a browser set to block site data must give you a normal table, not a
	   broken one.
	   ========================================================================== */

	let columnSizing = $state<ColumnSizingState>({});
	/** null means "as wide as the page gives us", which is the default. */
	let tableWidth = $state<number | null>(null);
	let shell = $state<HTMLElement | null>(null);

	const storeKey = $derived(`table-widths:${page.url.pathname}:${fileName}`);

	/** Restores on arrival, and again whenever the screen changes under us. */
	$effect(() => {
		let saved: { columns?: ColumnSizingState; width?: number | null } | null = null;
		try {
			saved = JSON.parse(localStorage.getItem(storeKey) ?? 'null');
		} catch {
			saved = null;
		}
		columnSizing = saved?.columns ?? {};
		tableWidth = saved?.width ?? null;
	});

	function persist() {
		try {
			if (!Object.keys(columnSizing).length && tableWidth === null) {
				localStorage.removeItem(storeKey);
			} else {
				localStorage.setItem(
					storeKey,
					JSON.stringify({ columns: columnSizing, width: tableWidth })
				);
			}
		} catch {
			// Nothing to do about it, and nothing that needs saying.
		}
	}

	/**
	 * Hands over to TanStack, but seeds the column's real rendered width first.
	 * Unsized columns report the library's default of 150 rather than what the
	 * browser actually laid out, so without this the column jumps to 150px the
	 * instant you touch the divider and then follows the mouse from there.
	 */
	function startColumnResize(event: MouseEvent | TouchEvent, header: any) {
		const cell = (event.currentTarget as HTMLElement).closest('th');
		if (cell && columnSizing[header.column.id] === undefined) {
			columnSizing = {
				...columnSizing,
				[header.column.id]: Math.round(cell.getBoundingClientRect().width)
			};
		}
		header.getResizeHandler()(event);
		addEventListener('mouseup', persist, { once: true });
		addEventListener('touchend', persist, { once: true });
	}

	const MIN_COLUMN = 64;

	function resetColumn(id: string) {
		const { [id]: _dropped, ...rest } = columnSizing;
		columnSizing = rest;
		persist();
	}

	/** The divider takes focus, so the arrow keys have to move it. */
	function nudgeColumn(event: KeyboardEvent, header: any) {
		const step = event.shiftKey ? 48 : 12;
		const direction = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
		if (!direction) return;
		event.preventDefault();
		const cell = (event.currentTarget as HTMLElement).closest('th');
		const from =
			columnSizing[header.column.id] ?? Math.round(cell?.getBoundingClientRect().width ?? 0);
		columnSizing = {
			...columnSizing,
			[header.column.id]: Math.max(from + direction * step, MIN_COLUMN)
		};
		persist();
	}

	const MIN_TABLE = 320;

	function shellBounds() {
		const width = shell?.getBoundingClientRect().width ?? 0;
		const max = shell?.parentElement?.getBoundingClientRect().width ?? width;
		return { width, max };
	}

	function startShellResize(event: PointerEvent) {
		const handle = event.currentTarget as HTMLElement;
		const { width: startWidth, max } = shellBounds();
		const startX = event.clientX;
		handle.setPointerCapture(event.pointerId);

		const move = (moved: PointerEvent) => {
			tableWidth = Math.round(
				Math.min(Math.max(startWidth + moved.clientX - startX, MIN_TABLE), max)
			);
		};
		const done = () => {
			handle.removeEventListener('pointermove', move);
			handle.releasePointerCapture(event.pointerId);
			persist();
		};

		handle.addEventListener('pointermove', move);
		handle.addEventListener('pointerup', done, { once: true });
		handle.addEventListener('pointercancel', done, { once: true });
	}

	function nudgeShell(event: KeyboardEvent) {
		const direction = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
		if (!direction) return;
		event.preventDefault();
		const { width, max } = shellBounds();
		const step = event.shiftKey ? 96 : 24;
		tableWidth = Math.round(Math.min(Math.max(width + direction * step, MIN_TABLE), max));
		persist();
	}

	function resetWidths() {
		tableWidth = null;
		persist();
	}

	/**
	 * The selection, for the bulk bar. Read straight off the table rather than
	 * from `selected`, which is an optional binding a screen may not have passed
	 * — the bar has to work whether or not anybody is listening.
	 */
	const selectedRows = $derived(table.getSelectedRowModel().rows.map((row) => row.original));

	const clearSelection = () => table.resetRowSelection();

	/* ==========================================================================
	   Reordering: the handle column, the drag and the arrow keys
	   ========================================================================== */

	/** The rows on screen are the list's own order, all of it: what a drag may rearrange. */
	const reorderLive = $derived(
		canReorder &&
			sorting.length === 0 &&
			!globalFilter &&
			columnFilters.length === 0 &&
			table.getFilteredRowModel().rows.length === data.length
	);

	function gripColumn(): ColumnDef<TData, unknown> {
		return {
			id: REORDER_ID,
			header: () => '',
			cell: ({ row }) =>
				renderComponent(RowGrip, {
					label: reorderLive
						? 'Drag to reorder, or use the arrow keys'
						: 'Clear the sort, search and filters to reorder',
					disabled: !reorderLive,
					dragging: draggingId === row.id,
					onpointerdown: (event: PointerEvent) => startDrag(event, row.id),
					onkeydown: (event: KeyboardEvent) => stepRow(event, row.id)
				}),
			enableSorting: false,
			enableHiding: false,
			enableGlobalFilter: false,
			enableColumnFilter: false,
			enableResizing: false,
			meta: { class: 'w-px pr-0' }
		};
	}

	const shownIds = () => ordered.map(idOf);

	/** `id` moved to where `target` is: before it going up, after it going down. */
	function moveTo(ids: string[], id: string, target: string): string[] {
		const at = ids.indexOf(target);
		if (at < 0 || target === id) return ids;
		const next = ids.filter((other) => other !== id);
		next.splice(at, 0, id);
		return next;
	}

	async function commit(ids: string[], before: string[]) {
		if (ids.join() === before.join()) {
			moved = null;
			return;
		}
		const saved = await reorder?.(ids);
		// Still this drag's order: a later drag has its own say.
		if (saved === false && moved?.ids === ids) moved = null;
	}

	/** What scrolls when a drag nears an edge: the table's own frame if it scrolls, or the page. */
	function scrollerOf(handle: HTMLElement): HTMLElement | null {
		let el = handle.parentElement;
		while (el) {
			const { overflowY } = getComputedStyle(el);
			if ((overflowY === 'auto' || overflowY === 'scroll') && el.scrollHeight > el.clientHeight)
				return el;
			el = el.parentElement;
		}
		return null;
	}

	function startDrag(event: PointerEvent, id: string) {
		if (!reorderLive || event.button !== 0) return;
		event.preventDefault();
		const handle = event.currentTarget as HTMLElement;
		const frame = scrollerOf(handle);
		const before = shownIds();
		const from = data;
		let ids = before;
		draggingId = id;
		refocus = null;

		let lastY = event.clientY;
		let scrolling = 0;
		const overRow = (y: number) => {
			const rect = handle.getBoundingClientRect();
			const under = document.elementFromPoint(rect.left + rect.width / 2, y);
			return under?.closest<HTMLElement>('[data-row-id]')?.dataset.rowId;
		};
		const follow = () => {
			const target = overRow(lastY);
			if (target && target !== id) {
				ids = moveTo(ids, id, target);
				moved = { from, ids };
			}
		};
		// Near the top or bottom edge it scrolls, so a long list can be crossed.
		const edgeScroll = () => {
			const box = frame?.getBoundingClientRect() ?? { top: 0, bottom: window.innerHeight };
			const step = lastY < box.top + 40 ? -12 : lastY > box.bottom - 40 ? 12 : 0;
			if (step) {
				if (frame) frame.scrollTop += step;
				else window.scrollBy(0, step);
				follow();
			}
			scrolling = requestAnimationFrame(edgeScroll);
		};
		scrolling = requestAnimationFrame(edgeScroll);

		const move = (e: PointerEvent) => {
			lastY = e.clientY;
			follow();
		};
		const stop = (cancelled: boolean) => {
			window.removeEventListener('pointermove', move);
			window.removeEventListener('pointerup', up);
			window.removeEventListener('pointercancel', cancel);
			cancelAnimationFrame(scrolling);
			draggingId = null;
			if (cancelled) moved = null;
			else void commit(ids, before);
		};
		const up = () => stop(false);
		const cancel = () => stop(true);
		window.addEventListener('pointermove', move);
		window.addEventListener('pointerup', up);
		window.addEventListener('pointercancel', cancel);
	}

	/** ↑ and ↓ on a handle move its row a place, and save at once; focus stays on the handle. */
	function stepRow(event: KeyboardEvent, id: string) {
		if (!reorderLive || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
		event.preventDefault();
		const before = shownIds();
		const at = before.indexOf(id);
		const to = at + (event.key === 'ArrowUp' ? -1 : 1);
		if (at < 0 || to < 0 || to >= before.length) return;
		const ids = moveTo(before, id, before[to]);
		moved = { from: data, ids };
		void commit(ids, before);
		refocus = { id, body: (event.currentTarget as HTMLElement).closest('tbody, [data-cards]') };
	}

	/*
	 * The handle keeps the focus, so ↑ ↑ ↑ walks a row up the list. Its button is drawn afresh
	 * when the row moves and again when the saved rows arrive, so it is found again after each.
	 */
	let refocus: { id: string; body: Element | null } | null = null;
	$effect(() => {
		void ordered;
		const target = refocus;
		if (!target) return;
		void tick().then(() => {
			// Only focus the redraw took away; once the reader has moved on, leave theirs alone.
			const active = document.activeElement;
			if (active && active !== document.body && !target.body?.contains(active)) {
				refocus = null;
				return;
			}
			target.body
				?.querySelector<HTMLElement>(`[data-row-id="${CSS.escape(target.id)}"] button[aria-label]`)
				?.focus();
		});
	});

	/* ==========================================================================
	   The chart pane: the filter tallies, drawn
	   ========================================================================== */

	const canChart = $derived(charts && facets.length > 0);
	let chartsOpen = $state(false);
	const chartFacets = $derived(
		facets.map((facet) => ({
			id: facet.column.id,
			label: facet.label,
			values: facet.values,
			selected: (facet.column.getFilterValue() as string[]) ?? []
		}))
	);

	/* The tab row: one facet, its values side by side. */
	const tabFacet = $derived(tabs ? facets.find((facet) => facet.column.id === tabs) : undefined);
	const tabChosen = $derived.by(() => {
		const selected = (tabFacet?.column.getFilterValue() as string[] | undefined) ?? [];
		// Several values ticked in the filter menu is no single tab; none is "All".
		return selected.length === 0 ? 'all' : selected.length === 1 ? selected[0] : null;
	});
	const tabTotal = $derived(tabFacet ? tabFacet.values.reduce((sum, v) => sum + v.count, 0) : 0);

	function chooseTab(value: string | null) {
		tabFacet?.column.setFilterValue(value === null ? undefined : [value]);
	}

	function toggleFacetValue(id: string, value: string) {
		const column = table.getColumn(id);
		if (!column) return;
		const selected = (column.getFilterValue() as string[]) ?? [];
		const next = selected.includes(value)
			? selected.filter((entry) => entry !== value)
			: [...selected, value];
		column.setFilterValue(next.length ? next : undefined);
	}

	/* ==========================================================================
	   Rows that open
	   ========================================================================== */

	const INTERACTIVE =
		'a, button, input, select, textarea, label, [role="checkbox"], [role="button"], [role="combobox"]';

	function openRow(event: MouseEvent, row: TData) {
		const href = rowHref?.(row);
		if (!href) return;
		if ((event.target as HTMLElement | null)?.closest(INTERACTIVE)) return;
		// Selecting text in a row is reading it, not opening it.
		if (window.getSelection()?.toString()) return;
		if (event.ctrlKey || event.metaKey || event.button === 1) {
			window.open(href, '_blank', 'noopener');
			return;
		}
		goto(href);
	}

	/* ==========================================================================
	   Alignment and the footer

	   `meta: { align: 'right' }` aligns a column (figures line up by their last
	   digit) and `meta: { class }` styles its cells. A column with a `footer`
	   gets a totals row; `summary` adds labelled lines under it.
	   ========================================================================== */

	function classOf(meta: unknown): string {
		const m = (meta ?? {}) as { align?: 'left' | 'center' | 'right'; class?: string };
		const align = m.align === 'right' ? 'text-right' : m.align === 'center' ? 'text-center' : '';
		return `${align} ${m.class ?? ''}`.trim();
	}

	/** The column kept in view on a sideways scroll: the second, or the third behind a handle. */
	const stickyIndex = $derived(canReorder ? 2 : 1);

	const hasFooter = $derived(allColumns.some((column) => column.footer !== undefined));
	const visibleColumnCount = $derived(table.getVisibleLeafColumns().length);
</script>

<!-- min-h-0 is required for flex-child overflow -->
{#snippet nothingHere()}
	<div class="mx-auto flex max-w-md flex-col items-center gap-2">
		<div
			class="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground"
		>
			{#if noPillarAccess}
				<Lock class="size-5" />
			{:else if filtered}
				<SearchX class="size-5" />
			{:else}
				<Inbox class="size-5" />
			{/if}
		</div>
		<p class="text-base font-semibold normal-case">{emptyHeading}</p>
		{#if emptyBody}
			<p class="text-sm font-normal text-muted-foreground normal-case">
				{emptyBody}
			</p>
		{/if}
		{#if filtered && !noPillarAccess}
			<Button variant="outline" size="sm" class="mt-2" onclick={clearFilters}>
				<X class="size-4" /> Clear filters
			</Button>
		{:else if emptyAction}
			<div class="mt-2">{@render emptyAction()}</div>
		{/if}
	</div>
{/snippet}

<!--
	The outer width used to be a pane in a two-pane group whose second pane was
	empty, so the handle dragged the table against nothing and its starting
	width was the visible column count times twenty. It is one element with a
	handle on its edge now, and the width it is dragged to is kept.
-->
<div class="mt-4 w-full {className}">
	<div
		bind:this={shell}
		class="relative rounded-lg bg-background"
		style={tableWidth !== null && !phone.current ? `width:${tableWidth}px` : undefined}
	>
		<ScrollArea orientation="vertical" class="w-full rounded-lg p-2">
			<div class="flex min-w-full flex-col gap-2 rounded-md border-0 px-1">
				<ScrollArea
					orientation="horizontal"
					class="flex w-full flex-row rounded-md border whitespace-nowrap"
				>
					<div
						class="flex w-full space-x-4 p-4
						"
					>
						{#if search}
							<Input
								type="search"
								placeholder="Search Table..."
								class="w-64 lg:w-full"
								bind:value={globalFilter}
								oninput={() => table.setGlobalFilter(globalFilter)}
							/>
						{/if}
						<DropdownMenu.Root>
							<DropdownMenu.Trigger>
								{#snippet child({ props })}
									<Button {...props} variant="outline" class="ml-auto"
										>Columns <ChevronDownIcon class="size-5" />
									</Button>
								{/snippet}
							</DropdownMenu.Trigger>
							<DropdownMenu.Content align="end">
								{#each table.getAllColumns().filter((col) => col.getCanHide()) as column (column)}
									<DropdownMenu.CheckboxItem
										class="capitalize"
										bind:checked={() => column.getIsVisible(), (v) => column.toggleVisibility(!!v)}
									>
										{column.id.replace(/([a-z])([A-Z])/g, '$1 $2')}
									</DropdownMenu.CheckboxItem>
								{/each}
							</DropdownMenu.Content>
						</DropdownMenu.Root>

						<!--
							Hidden unless there is a choice to make. A table of two rows
							offered a menu holding "2", which is not a page size so much as
							a statement of how many rows there are.
						-->
						{#if !serverSide && getTableBreakpoints(data).length > 1}
							<DropdownMenu.Root>
								<DropdownMenu.Trigger>
									{#snippet child({ props })}
										<!--
											It sets how many rows a page holds, so it says so. Labelled
											"Pages", it read as the pager it sits next to, and the number
											it is showing is the useful half of the answer anyway.
										-->
										<Button {...props} variant="outline" class="ml-auto">
											{pagination.pageSize} per page <ChevronDownIcon class="size-5" />
										</Button>
									{/snippet}
								</DropdownMenu.Trigger>
								<DropdownMenu.Content align="center" class="flex w-4! flex-col">
									{#each getTableBreakpoints(data) as column (column)}
										<DropdownMenu.Item
											class="w-4! capitalize"
											onclick={() => {
												table.setPageSize(column);
											}}
										>
											{#snippet child({ props })}
												<Button
													{...props}
													variant={pagination.pageSize === column ? 'default' : 'ghost'}
													size="icon"
													class="max-w-16"
													>{column}
												</Button>
											{/snippet}
										</DropdownMenu.Item>
									{/each}
								</DropdownMenu.Content>
							</DropdownMenu.Root>
						{/if}
						<TableExport {fileName} tableId="#{uniqueTableId}" />
						<Button variant="outline" class="shrink-0">
							<ListOrdered />
							{resultCount} Results
						</Button>
						{#if canChart}
							<Button
								variant={chartsOpen ? 'default' : 'outline'}
								class="shrink-0"
								aria-expanded={chartsOpen}
								onclick={() => (chartsOpen = !chartsOpen)}
							>
								<ChartColumnBig />
								Chart
							</Button>
						{/if}
					</div>
				</ScrollArea>

				{#if canChart && chartsOpen}
					<TableCharts facets={chartFacets} onToggle={toggleFacetValue} {subject} />
				{/if}

				{#if facets.length}
					<!--
						The filters live on the surface, not behind one button. What a
						table can be narrowed by is part of what the table is, and
						hiding it meant nobody found it — the row says "Group",
						"Licence", "Status" before anything is clicked.
					-->
					<div class="flex flex-wrap items-center gap-1.5">
						<span class="text-xs tracking-wide text-muted-foreground uppercase">Filter by</span>
						{#each facets as facet (facet.column.id)}
							<FacetFilter
								label={facet.label}
								values={facet.values}
								selected={(facet.column.getFilterValue() as string[]) ?? []}
								onchange={(next) => facet.column.setFilterValue(next.length ? next : undefined)}
							/>
						{/each}
					</div>
				{/if}

				{#if tabFacet}
					<div class="flex flex-wrap gap-1 border-b" role="group" aria-label={tabFacet.label}>
						{#each [{ value: null, label: 'All', count: tabTotal }, ...tabFacet.values] as tab (tab.value ?? '')}
							{@const active = tabChosen === (tab.value ?? 'all')}
							<button
								type="button"
								aria-pressed={active}
								onclick={() => chooseTab(tab.value)}
								class="-mb-px flex items-center gap-1.5 border-b-2 px-3 py-1.5 text-sm capitalize transition-colors {active
									? 'border-primary font-medium text-foreground'
									: 'border-transparent text-muted-foreground hover:text-foreground'}"
							>
								{tab.label}
								<span class="rounded-full bg-muted px-1.5 text-xs tabular-nums">{tab.count}</span>
							</button>
						{/each}
					</div>
				{/if}

				{#if activeFacets.length}
					<!--
						The same chips the server-filtered screens carry. A table showing
						four of forty rows looks exactly like a table with four rows in
						it, and the dropdowns above cannot say which of them is why.
					-->
					<div class="flex flex-wrap items-center gap-1.5">
						<span class="text-xs text-muted-foreground">Showing only:</span>
						{#each activeFacets as chip (chip.column.id + chip.value)}
							<button
								type="button"
								title="Remove this filter"
								onclick={() => dropFacetValue(chip.column, chip.value)}
								class="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 py-0.5 pr-1.5 pl-2.5 text-xs font-medium text-foreground capitalize transition-colors hover:border-primary hover:bg-primary/20"
							>
								{chip.label}
								<X class="size-3 opacity-70" />
							</button>
						{/each}
						<Button
							variant="ghost"
							size="sm"
							class="h-6 px-2 text-xs"
							onclick={() => (columnFilters = [])}
						>
							Clear all
						</Button>
					</div>
				{/if}

				{#if selectable && bulkActions && selectedRows.length}
					<div
						class="flex flex-wrap items-center gap-2 rounded-md border border-primary/40 bg-primary/5 p-2"
					>
						<span class="px-2 text-sm font-medium">
							{selectedRows.length} selected
						</span>
						{@render bulkActions({ rows: selectedRows, clear: clearSelection })}
						<Button variant="ghost" size="sm" class="ml-auto" onclick={clearSelection}>
							<X class="size-4" /> Clear
						</Button>
					</div>
				{/if}

				{#if phone.current}
					<div class="flex flex-col gap-2" data-cards>
						{#each table.getRowModel().rows as row (row.id)}
							{@const parts = cardCells(row)}
							<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions
							     (the card's own link cell is the keyboard's way in) -->
							<div
								class="rounded-lg border bg-card p-3 data-[state=selected]:border-primary data-[state=selected]:bg-primary/5 {rowHref?.(
									row.original
								)
									? 'cursor-pointer'
									: ''} {draggingId === row.id ? 'shadow-md' : ''} {rowClass?.(row.original) ?? ''}"
								data-state={row.getIsSelected() && 'selected'}
								data-row-id={canReorder ? row.id : undefined}
								onclick={(event) => openRow(event, row.original)}
							>
								<div class="flex items-start gap-2">
									{#if parts.grip}
										<FlexRender
											content={parts.grip.column.columnDef.cell}
											context={parts.grip.getContext()}
										/>
									{/if}
									{#if parts.select}
										<FlexRender
											content={parts.select.column.columnDef.cell}
											context={parts.select.getContext()}
										/>
									{/if}
									{#if parts.index}
										<span class="text-xs text-muted-foreground">
											<FlexRender
												content={parts.index.column.columnDef.cell}
												context={parts.index.getContext()}
											/>
										</span>
									{/if}
									{#if parts.heading}
										<div class="min-w-0 flex-1 font-medium">
											<FlexRender
												content={parts.heading.column.columnDef.cell}
												context={parts.heading.getContext()}
											/>
										</div>
									{/if}
								</div>

								{#if parts.fields.length}
									<dl class="mt-2 flex flex-col gap-1 border-t pt-2">
										{#each parts.fields as cell (cell.id)}
											<div class="flex items-baseline justify-between gap-3">
												<dt
													class="shrink-0 text-[10px] tracking-wider text-muted-foreground uppercase"
												>
													{labelFor(cell.column)}
												</dt>
												<dd class="min-w-0 text-right text-sm">
													<FlexRender
														content={cell.column.columnDef.cell}
														context={cell.getContext()}
													/>
												</dd>
											</div>
										{/each}
									</dl>
								{/if}

								{#if parts.actions.length}
									<div class="mt-2 flex flex-wrap items-center justify-end gap-2 border-t pt-2">
										{#each parts.actions as cell (cell.id)}
											<FlexRender
												content={cell.column.columnDef.cell}
												context={cell.getContext()}
											/>
										{/each}
									</div>
								{/if}
							</div>
						{:else}
							<div class="rounded-lg border py-12 text-center">
								{@render nothingHere()}
							</div>
						{/each}
						{#if summary.length}
							<dl class="flex flex-col gap-1 rounded-lg border bg-muted/60 p-3 text-sm">
								{#each summary as line, i (i)}
									<div class="flex justify-between gap-3 {line.strong ? 'font-bold' : ''}">
										<dt>{line.label}</dt>
										<dd class="tabular-nums">{line.value}</dd>
									</div>
								{/each}
							</dl>
						{/if}
					</div>
				{:else}
					<div class="rounded-md border">
						<Table.Root id={uniqueTableId} class="group/table relative max-h-96">
							<Table.Header>
								{#each table.getHeaderGroups() as headerGroup (headerGroup.id)}
									<Table.Row>
										{#each headerGroup.headers as header, index (header.id)}
											<Table.Head
												colspan={header.colSpan}
												style={columnSizing[header.column.id]
													? `width:${columnSizing[header.column.id]}px`
													: undefined}
												class="relative {index === stickyIndex
													? 'sticky left-0 z-10 bg-background'
													: ''} p-0 px-2 text-start"
											>
												{#if !header.isPlaceholder}
													{#if header.column.getCanSort() && typeof header.column.columnDef.header === 'string'}
														<!--
														A column that can be sorted gets a control saying so, whether
														or not the screen that defined it remembered to ask for one.
														Half the columns in the dashboard were already sortable and
														simply looked like plain text, so nobody clicked them.
													-->
														<DataTableSort
															name={labelFor(header.column)}
															sorted={header.column.getIsSorted()}
															onclick={header.column.getToggleSortingHandler()}
														/>
													{:else}
														<FlexRender
															content={header.column.columnDef.header}
															context={header.getContext()}
														/>
													{/if}
												{/if}

												{#if header.column.getCanResize()}
													<!--
													A divider rather than an edge you have to find: it is
													always faintly there, darkens under the cursor, and
													takes focus so the arrow keys can move it too.
												-->
													<button
														type="button"
														aria-label="Resize {columnLabel(header.column.id)} column"
														onmousedown={(event) => startColumnResize(event, header)}
														ontouchstart={(event) => startColumnResize(event, header)}
														ondblclick={() => resetColumn(header.column.id)}
														onkeydown={(event) => nudgeColumn(event, header)}
														class="absolute inset-y-1 -right-px z-20 w-1.5 cursor-col-resize touch-none rounded-full bg-border/60 opacity-0 transition-opacity group-hover/table:opacity-100 hover:bg-primary hover:opacity-100 focus-visible:bg-primary focus-visible:opacity-100 focus-visible:outline-none"
													></button>
												{/if}
											</Table.Head>
										{/each}
									</Table.Row>
								{/each}
							</Table.Header>
							<Table.Body>
								{#each table.getRowModel().rows as row (row.id)}
									<Table.Row
										data-state={row.getIsSelected() && 'selected'}
										data-row-id={canReorder ? row.id : undefined}
										class="{rowHref?.(row.original) ? 'cursor-pointer' : ''} {draggingId === row.id
											? 'bg-muted/70 shadow-sm'
											: ''} {rowClass?.(row.original) ?? ''}"
										onclick={(event: MouseEvent) => openRow(event, row.original)}
									>
										{#each row.getVisibleCells() as cell, index (cell.id)}
											<Table.Cell
												class="word-break capitalize {index === stickyIndex
													? 'sticky left-0 z-10 bg-background'
													: ''} {classOf(cell.column.columnDef.meta)}"
											>
												<FlexRender
													content={cell.column.columnDef.cell}
													context={cell.getContext()}
												/>
											</Table.Cell>
										{/each}
									</Table.Row>
								{:else}
									<Table.Row class="hover:bg-transparent">
										<Table.Cell colspan={visibleColumnCount} class="py-12 text-center">
											{@render nothingHere()}
										</Table.Cell>
									</Table.Row>
								{/each}
							</Table.Body>
							{#if hasFooter || summary.length}
								<Table.Footer class="bg-muted/60 font-medium">
									{#each hasFooter ? table.getFooterGroups() : [] as footerGroup (footerGroup.id)}
										<Table.Row>
											{#each footerGroup.headers as footer (footer.id)}
												<Table.Cell
													colspan={footer.colSpan}
													class={classOf(footer.column.columnDef.meta)}
												>
													{#if !footer.isPlaceholder}
														<FlexRender
															content={footer.column.columnDef.footer}
															context={footer.getContext()}
														/>
													{/if}
												</Table.Cell>
											{/each}
										</Table.Row>
									{/each}
									{#each summary as line, i (i)}
										<Table.Row class={line.strong ? 'font-bold' : ''}>
											{#if visibleColumnCount > 1}
												<Table.Cell colspan={visibleColumnCount - 1} class="text-right">
													{line.label}
												</Table.Cell>
											{/if}
											<Table.Cell class="text-right">{line.value}</Table.Cell>
										</Table.Row>
									{/each}
								</Table.Footer>
							{/if}
						</Table.Root>

						{#if !serverSide && table.getPageCount() > 1}
							<div
								class="absolute -bottom-5 flex w-full items-end justify-end space-x-2 justify-self-center py-4"
							>
								<Button
									variant="outline"
									size="sm"
									onclick={() => table.previousPage()}
									disabled={!table.getCanPreviousPage()}
								>
									Previous
								</Button>
								<Button
									variant="outline"
									size="sm"
									onclick={() => table.nextPage()}
									disabled={!table.getCanNextPage()}
								>
									Next
								</Button>
							</div>
						{/if}
					</div>
				{/if}
			</div>
		</ScrollArea>

		<!--
			Hidden on a phone, where the table already fills the screen and there
			is nothing to give the width back to.
		-->
		{#if !phone.current}
			<button
				type="button"
				aria-label="Resize the table"
				onpointerdown={startShellResize}
				ondblclick={resetWidths}
				onkeydown={nudgeShell}
				title="Drag to resize. Double-click to fit the page."
				class="group/handle absolute inset-y-0 -right-2 flex w-4 cursor-col-resize touch-none items-center justify-center focus-visible:outline-none"
			>
				<span
					class="h-10 w-1 rounded-full bg-border transition-colors group-hover/handle:bg-primary group-focus-visible/handle:bg-primary"
				></span>
			</button>
		{/if}
	</div>
</div>
