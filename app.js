/* ============================================================
   SnippetDiary — app.js
   ============================================================ */

'use strict';

// --- Tag Colors ---
const TAG_COLORS = ['#3B82F6','#8B5CF6','#EC4899','#F97316','#34D399','#FBBF24','#6366F1'];

function tagColor(name) {
  let h = 0;
  for (let c of name) h = (h * 31 + c.charCodeAt(0)) % TAG_COLORS.length;
  return TAG_COLORS[h];
}

// --- State ---
let state = {
  topics: [],
  snippets: [],         // snippets for current topic
  activeTopic: null,
  editingId: null,      // snippet id being edited (null = new)
  viewingId: null,      // snippet id in view modal
  pendingTags: [],      // tags in editor
  searchQuery: '',
};

// --- Toast ---
function toast(msg, type = 'success') {
  const icon = type === 'success' ? 'fa-circle-check' : 'fa-circle-xmark';
  const $t = $(`
    <div class="toast ${type}">
      <i class="fa-solid ${icon}"></i>
      <span>${$('<span>').text(msg).html()}</span>
    </div>
  `);
  $('#toast-container').append($t);
  setTimeout(() => {
    $t.addClass('dismissing');
    setTimeout(() => $t.remove(), 260);
  }, 3000);
}

// --- API Helpers ---
function api(method, url, data) {
  return $.ajax({
    method,
    url,
    contentType: 'application/json',
    data: data ? JSON.stringify(data) : undefined,
  });
}

// --- Format date ---
function formatDate(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// --- Render tag badge (for cards / view modal) ---
function renderTagBadge(name, isLocked) {
  const color = tagColor(name);
  const lock = isLocked ? '<i class="fa-solid fa-lock"></i>' : '';
  return `<span class="tag-badge ${isLocked ? 'locked' : ''}" style="--tag-color:${color}">${lock}${$('<span>').text(name).html()}</span>`;
}

// --- Render Topics Sidebar ---
function renderTopics() {
  const $list = $('#topic-list').empty();
  state.topics.forEach(name => {
    const isActive = name === state.activeTopic;
    const $li = $(`
      <li class="topic-item ${isActive ? 'active' : ''}" data-topic="${$('<span>').text(name).html()}">
        <span class="topic-label">${$('<span>').text(name).html()}</span>
        <button class="topic-delete-btn" title="Delete topic"><i class="fa-solid fa-trash-can"></i></button>
      </li>
    `);
    $list.append($li);
  });
}

// --- Load Topics ---
function loadTopics() {
  return api('GET', '/api/topics').then(topics => {
    state.topics = topics;
    renderTopics();
  });
}

// --- Load Snippets for active topic ---
function loadSnippets(topic) {
  return api('GET', '/api/snippets', null).then(() => {}).catch(() => {});
  // Actually filter by topic:
}

function loadSnippetsForTopic(topic) {
  return api('GET', `/api/snippets?topic=${encodeURIComponent(topic)}`).then(snippets => {
    state.snippets = snippets;
    renderSnippets(snippets);
  });
}

// --- Render Snippets ---
function renderSnippets(snippets) {
  const $container = $('#snippets-container').empty();
  const filtered = filterBySearch(snippets);

  $('#snippet-count').text(filtered.length > 0 ? `${filtered.length} snippet${filtered.length !== 1 ? 's' : ''}` : '');

  if (filtered.length === 0) {
    $container.hide();
    $('#empty-state').show();
    return;
  }

  $container.show();
  $('#empty-state').hide();

  filtered.forEach(s => {
    const lockedTag = state.activeTopic;
    const otherTags = s.tags.filter(t => t !== lockedTag);
    const allTagsHtml = [lockedTag, ...otherTags]
      .filter(Boolean)
      .map((t, i) => renderTagBadge(t, i === 0 && t === lockedTag))
      .join('');

    const $card = $(`
      <div class="snippet-card" data-id="${s.id}">
        <div class="card-actions">
          <button class="card-action-btn edit" title="Edit"><i class="fa-solid fa-pen"></i></button>
          <button class="card-action-btn delete" title="Delete"><i class="fa-solid fa-trash-can"></i></button>
        </div>
        <div class="card-header">
          <span class="card-title">${$('<span>').text(s.title).html()}</span>
          <span class="card-date">${formatDate(s.created_at)}</span>
        </div>
        <div class="card-tags">${allTagsHtml}</div>
        <pre class="card-preview">${$('<pre>').text(s.content).html()}</pre>
      </div>
    `);
    $container.append($card);
  });
}

// --- Search filter ---
function filterBySearch(snippets) {
  const q = state.searchQuery.toLowerCase().trim();
  if (!q) return snippets;
  return snippets.filter(s =>
    s.title.toLowerCase().includes(q) ||
    s.content.toLowerCase().includes(q) ||
    s.tags.some(t => t.toLowerCase().includes(q))
  );
}

// --- Select Topic ---
function selectTopic(name) {
  state.activeTopic = name;
  state.searchQuery = '';
  $('#search-input').val('');
  $('#active-topic-name').text(name);
  $('#new-snippet-btn').prop('disabled', false);
  renderTopics();
  loadSnippetsForTopic(name);
}

// --- Sidebar Toggle ---
$('#sidebar-toggle-btn').on('click', () => {
  $('#sidebar').toggleClass('collapsed');
});

// --- New Topic ---
$('#new-topic-btn').on('click', () => {
  const name = prompt('Enter topic name:');
  if (!name || !name.trim()) return;
  api('POST', '/api/topics', { name: name.trim() })
    .done(() => {
      toast('Topic added');
      loadTopics();
    })
    .fail(xhr => {
      const msg = xhr.responseJSON?.error || 'Failed to add topic';
      toast(msg, 'error');
    });
});

// --- Topic click (delegated) ---
$('#topic-list').on('click', '.topic-item', function(e) {
  if ($(e.target).closest('.topic-delete-btn').length) return;
  const name = $(this).data('topic');
  selectTopic(name);
});

// --- Delete Topic (delegated) ---
$('#topic-list').on('click', '.topic-delete-btn', function(e) {
  e.stopPropagation();
  const name = $(this).closest('.topic-item').data('topic');
  if (!confirm(`Delete topic "${name}" and all its snippets?`)) return;
  api('DELETE', `/api/topics/${encodeURIComponent(name)}`)
    .done(() => {
      toast('Topic deleted');
      if (state.activeTopic === name) {
        state.activeTopic = null;
        state.snippets = [];
        $('#active-topic-name').text('Select a topic');
        $('#new-snippet-btn').prop('disabled', true);
        $('#snippets-container').empty().hide();
        $('#empty-state').show();
        $('#snippet-count').text('');
      }
      loadTopics();
    })
    .fail(() => toast('Failed to delete topic', 'error'));
});

// ============================================================
// Tag Editor (in snippet modal)
// ============================================================

function renderPendingTags() {
  const $display = $('#tags-display').empty();
  state.pendingTags.forEach((tag, idx) => {
    const color = tagColor(tag);
    const isLocked = (idx === 0 && tag === state.activeTopic);
    const $pill = $(`
      <span class="tag-pill ${isLocked ? 'locked' : ''}" style="--tag-color:${color}">
        ${isLocked ? '<i class="fa-solid fa-lock" style="font-size:9px;opacity:0.7;"></i>' : ''}
        <span>${$('<span>').text(tag).html()}</span>
        ${!isLocked ? `<button class="tag-pill-remove" data-tag="${$('<span>').text(tag).html()}" title="Remove tag"><i class="fa-solid fa-xmark"></i></button>` : ''}
      </span>
    `);
    $display.append($pill);
  });
}

$('#tags-input-area').on('click', function() {
  $('#tag-input').focus();
});

$('#tag-input').on('keydown', function(e) {
  if (e.key === 'Enter' || e.key === ',') {
    e.preventDefault();
    const val = $(this).val().trim();
    if (val && !state.pendingTags.includes(val)) {
      state.pendingTags.push(val);
      renderPendingTags();
    }
    $(this).val('');
  } else if (e.key === 'Backspace' && !$(this).val()) {
    // Remove last non-locked tag
    if (state.pendingTags.length > 1) {
      state.pendingTags.pop();
      renderPendingTags();
    }
  }
});

$('#tags-display').on('click', '.tag-pill-remove', function() {
  const tag = $(this).data('tag');
  state.pendingTags = state.pendingTags.filter(t => t !== tag);
  renderPendingTags();
});

// ============================================================
// Snippet Modal — Open / Close
// ============================================================

function openSnippetModal(snippet) {
  state.editingId = snippet ? snippet.id : null;
  $('#modal-title').text(snippet ? 'Edit Snippet' : 'New Snippet');

  // Title
  const title = snippet ? snippet.title : '';
  $('#snippet-title-input').val(title);
  $('#title-char-count').text(`${title.length}/50`);

  // Tags
  if (snippet) {
    state.pendingTags = [...snippet.tags];
  } else {
    state.pendingTags = state.activeTopic ? [state.activeTopic] : [];
  }
  renderPendingTags();
  $('#tag-input').val('');

  // Content
  $('#snippet-content-input').val(snippet ? snippet.content : '');

  $('#snippet-modal').removeAttr('hidden');
  $('#snippet-title-input').focus();
}

function closeModal(id) {
  $('#' + id).attr('hidden', '');
}

// Close buttons
$(document).on('click', '.modal-close-btn', function() {
  const id = $(this).data('modal');
  closeModal(id);
});

// Click outside modal box
$(document).on('click', '.modal-overlay', function(e) {
  if ($(e.target).is('.modal-overlay')) {
    closeModal($(this).attr('id'));
  }
});

// Escape key
$(document).on('keydown', function(e) {
  if (e.key === 'Escape') {
    $('.modal-overlay:not([hidden])').each(function() {
      closeModal($(this).attr('id'));
    });
  }
});

// Title char counter
$('#snippet-title-input').on('input', function() {
  $('#title-char-count').text(`${$(this).val().length}/50`);
});

// New Snippet button
$('#new-snippet-btn').on('click', () => {
  if (!state.activeTopic) return;
  openSnippetModal(null);
});

// --- Save Snippet ---
$('#save-snippet-btn').on('click', () => {
  const title = $('#snippet-title-input').val().trim();
  if (!title) {
    toast('Title is required', 'error');
    $('#snippet-title-input').focus();
    return;
  }
  const content = $('#snippet-content-input').val();
  const tags = [...state.pendingTags];

  const payload = { title, content, tags };

  if (state.editingId) {
    api('PUT', `/api/snippets/${state.editingId}`, payload)
      .done(() => {
        closeModal('snippet-modal');
        toast('Snippet saved');
        loadSnippetsForTopic(state.activeTopic);
      })
      .fail(() => toast('Failed to save snippet', 'error'));
  } else {
    api('POST', '/api/snippets', payload)
      .done(() => {
        closeModal('snippet-modal');
        toast('Snippet saved');
        loadSnippetsForTopic(state.activeTopic);
      })
      .fail(() => toast('Failed to save snippet', 'error'));
  }
});

// ============================================================
// Card Actions
// ============================================================

// Click card → view modal
$('#snippets-container').on('click', '.snippet-card', function(e) {
  if ($(e.target).closest('.card-action-btn').length) return;
  const id = $(this).data('id');
  openViewModal(id);
});

// Edit button
$('#snippets-container').on('click', '.card-action-btn.edit', function(e) {
  e.stopPropagation();
  const id = $(this).closest('.snippet-card').data('id');
  const snippet = state.snippets.find(s => s.id === id);
  if (snippet) openSnippetModal(snippet);
});

// Delete button
$('#snippets-container').on('click', '.card-action-btn.delete', function(e) {
  e.stopPropagation();
  const id = $(this).closest('.snippet-card').data('id');
  const snippet = state.snippets.find(s => s.id === id);
  if (!snippet) return;
  if (!confirm(`Delete "${snippet.title}"?`)) return;
  api('DELETE', `/api/snippets/${id}`)
    .done(() => {
      toast('Snippet deleted');
      loadSnippetsForTopic(state.activeTopic);
    })
    .fail(() => toast('Failed to delete snippet', 'error'));
});

// ============================================================
// View Modal
// ============================================================

function openViewModal(id) {
  const snippet = state.snippets.find(s => s.id === id);
  if (!snippet) return;
  state.viewingId = id;

  $('#view-modal-title').text(snippet.title);

  const $tags = $('#view-modal-tags').empty();
  snippet.tags.forEach((t, i) => {
    const isLocked = (i === 0 && t === state.activeTopic);
    $tags.append(renderTagBadge(t, isLocked));
  });

  $('#view-modal-content').text(snippet.content);
  $('#copy-btn').removeClass('copied').html('<i class="fa-regular fa-copy"></i> Copy');

  $('#view-modal').removeAttr('hidden');
}

// Copy to clipboard
$('#copy-btn').on('click', function() {
  const text = $('#view-modal-content').text();
  navigator.clipboard.writeText(text).then(() => {
    $(this).addClass('copied').html('<i class="fa-solid fa-check"></i> Copied!');
    toast('Copied to clipboard');
    setTimeout(() => {
      $(this).removeClass('copied').html('<i class="fa-regular fa-copy"></i> Copy');
    }, 2000);
  }).catch(() => {
    toast('Failed to copy', 'error');
  });
});

// Edit from view modal
$('#edit-from-view-btn').on('click', () => {
  const snippet = state.snippets.find(s => s.id === state.viewingId);
  if (!snippet) return;
  closeModal('view-modal');
  openSnippetModal(snippet);
});

// ============================================================
// Search
// ============================================================

let searchDebounce = null;
$('#search-input').on('input', function() {
  clearTimeout(searchDebounce);
  searchDebounce = setTimeout(() => {
    state.searchQuery = $(this).val();
    renderSnippets(state.snippets);
  }, 300);
});

// ============================================================
// Init
// ============================================================

$(function() {
  loadTopics();
  // Show empty state by default
  $('#snippets-container').hide();
  $('#empty-state').show();
});
