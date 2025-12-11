(() => {
  // If the site is served from a subdirectory (e.g., /startbootstrap-personal-gh-pages/),
  // use a relative API base so requests resolve correctly.
  const API_BASE = "../api";
  const TOKEN_KEY = "resume-token";

  let token = localStorage.getItem(TOKEN_KEY) || "";
  let isAuthed = Boolean(token);
  const state = {
    data: {
      about: { id: 1, summary: "", image_url: "", details: [] },
      skills: [],
      projects: [],
      education: [],
      certifications: [],
    },
    loaded: false,
  };

  // Utility function to escape HTML for XSS prevention
  function escapeHtml(text) {
    if (!text) return "";
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  const siteSettingsSection = document.getElementById("site-settings-section");
  const aboutSection = document.getElementById("about-section");
  const skillsSection = document.getElementById("skills-section");
  const languagesSection = document.getElementById("languages-section");
  const projectsSection = document.getElementById("projects-section");
  const educationSection = document.getElementById("education-section");
  const loginForm = document.getElementById("login-form");
  const logoutBtn = document.getElementById("logout-btn");
  const authStatus = document.getElementById("auth-status");
  const loginSuccess = document.getElementById("login-success");
  const loginFail = document.getElementById("login-fail");

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value.trim();
    try {
      const res = await fetchJSON(`${API_BASE}/auth.php`, {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      token = res.token;
      localStorage.setItem(TOKEN_KEY, token);
      isAuthed = true;
      updateAuthUI(true);
      await loadData();
      await loadColors();
    } catch (err) {
      console.error(err);
      showLoginError();
    }
  });

  logoutBtn.addEventListener("click", () => {
    token = "";
    isAuthed = false;
    localStorage.removeItem(TOKEN_KEY);
    updateAuthUI(false);
    renderAll();
  });

  function updateAuthUI(authed) {
    if (authed) {
      authStatus.textContent = "Unlocked";
      authStatus.classList.remove("bg-light", "text-dark");
      authStatus.classList.add("bg-success", "text-white");
      loginSuccess.classList.remove("d-none");
      loginFail.classList.add("d-none");
      logoutBtn.classList.remove("d-none");
      loginForm.classList.add("d-none");
      // Show Edit Colors button
      const editColorsBtn = document.getElementById("edit-colors-btn");
      if (editColorsBtn) editColorsBtn.classList.remove("d-none");
      // Setup color editor after login
      loadColors();
    } else {
      authStatus.textContent = "Locked";
      authStatus.classList.remove("bg-success", "text-white");
      authStatus.classList.add("bg-light", "text-dark");
      loginSuccess.classList.add("d-none");
      loginFail.classList.add("d-none");
      logoutBtn.classList.add("d-none");
      loginForm.classList.remove("d-none");
      loginForm.reset();
      // Hide Edit Colors button
      const editColorsBtn = document.getElementById("edit-colors-btn");
      if (editColorsBtn) editColorsBtn.classList.add("d-none");
    }
  }

  function showLoginError() {
    loginFail.classList.remove("d-none");
    setTimeout(() => loginFail.classList.add("d-none"), 2500);
  }

  function handleUnauthorized() {
    token = "";
    isAuthed = false;
    localStorage.removeItem(TOKEN_KEY);
    updateAuthUI(false);
  }

  async function fetchJSON(url, options = {}) {
    const headers = options.headers || {};
    headers["Content-Type"] = "application/json";
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    } else {
      console.warn("fetchJSON called without token for:", url);
    }
    const res = await fetch(url, { ...options, headers });
    if (res.status === 401) {
      // Try to get error message from response
      let errorMsg = "Unauthorized";
      try {
        const errorData = await res.json();
        errorMsg = errorData.error || errorMsg;
      } catch (e) {
        const text = await res.text();
        if (text) errorMsg = text;
      }
      handleUnauthorized();
      throw new Error(errorMsg);
    }
    if (!res.ok) {
      // Try to parse JSON error, fallback to text
      let errorMsg = "Request failed";
      try {
        const errorData = await res.json();
        errorMsg = errorData.error || errorMsg;
      } catch (e) {
        const text = await res.text();
        if (text) errorMsg = text;
      }
      throw new Error(errorMsg);
    }
    return res.json();
  }

  async function loadData() {
    try {
      const [about, skills, projects, education, certs] = await Promise.all([
        fetchJSON(`${API_BASE}/about.php`),
        fetchJSON(`${API_BASE}/skills.php`),
        fetchJSON(`${API_BASE}/projects.php`),
        fetchJSON(`${API_BASE}/education.php`),
        fetchJSON(`${API_BASE}/certifications.php`),
      ]);

      // Separate details by category
      const snapshotDetails = (about.details || []).filter(d => (d.category || 'snapshot') === 'snapshot');
      const humanDetails = (about.details || []).filter(d => (d.category || 'snapshot') === 'human');
      
      state.data.about = {
        id: about.id,
        summary: about.summary || "",
        image_url: about.image_url || "../assets/profile.png",
        site_name: about.site_name || "Avery Quinn",
        details: about.details || [],
        snapshot_details: snapshotDetails,
        human_details: humanDetails,
        social_links: about.social_links || {},
      };
      state.data.skills = groupSkills(skills.skills || []);
      state.data.projects = (projects.projects || []).map((p) => ({
        id: p.id,
        title: p.title,
        description: p.description,
        tech: p.tech || "",
        image_url: p.image_url || "https://dummyimage.com/600x400/000/fff",
      }));
      state.data.education = education.education || [];
      state.data.certifications = certs.certifications || [];
      state.loaded = true;
      renderAll();
      await loadColors();
    } catch (err) {
      console.error("Failed to load data", err);
      const errorMsg = err.message || "Unknown error";
      console.error("Error details:", errorMsg);
      alert(`Failed to load data from backend.\n\nError: ${errorMsg}\n\nPlease check:\n1. Database is running\n2. Database 'portfolio' exists\n3. Tables are created (run schema.sql)\n4. API files are accessible`);
    }
  }

  function groupSkills(skillsFlat) {
    const grouped = {};
    skillsFlat.forEach((s) => {
      if (!grouped[s.category]) grouped[s.category] = [];
      grouped[s.category].push({ id: s.id, item: s.item });
    });
    return Object.entries(grouped).map(([category, items]) => ({
      category,
      items,
    }));
  }

  function flattenSkills(grouped) {
    return grouped.flatMap((group) => group.items.map((i) => ({ ...i, category: group.category })));
  }

  function renderAll() {
    renderSiteSettings();
    renderAbout();
    renderSkills();
    renderProjects();
    renderEducation();
    loadColors();
  }
  
  function renderSiteSettings() {
    const { about } = state.data;
    if (!siteSettingsSection) return;
    
    siteSettingsSection.innerHTML = `
      <div class="card shadow border-0 rounded-4 mb-4">
        <div class="card-body p-5">
          <div class="d-flex align-items-center justify-content-between mb-3">
            <div>
              <h2 class="fw-bolder mb-1 text-gradient">Site Settings</h2>
              <p class="text-muted mb-0">Customize your site's branding</p>
            </div>
          </div>
          <div class="row">
            <div class="col-md-6">
              <label class="form-label fw-semibold">Site Name / Navbar Brand</label>
              <div class="input-group">
                <input type="text" class="form-control" id="site-name-input" value="${escapeHtml(about.site_name || 'Avery Quinn')}" placeholder="Your Name">
                ${isAuthed ? '<button class="btn btn-primary" id="save-site-name-btn">Save</button>' : ''}
              </div>
              <div class="form-text">This appears in the navbar on all pages</div>
            </div>
          </div>
        </div>
      </div>
    `;
    
    if (isAuthed) {
      const saveSiteNameBtn = document.getElementById("save-site-name-btn");
      if (saveSiteNameBtn) {
        const newSaveBtn = saveSiteNameBtn.cloneNode(true);
        saveSiteNameBtn.parentNode.replaceChild(newSaveBtn, saveSiteNameBtn);
        newSaveBtn.addEventListener("click", async () => {
          const siteName = document.getElementById("site-name-input").value.trim();
          if (!siteName) {
            alert("Please enter a site name");
            return;
          }
          try {
            await fetchJSON(`${API_BASE}/about.php`, {
              method: "PUT",
              body: JSON.stringify({ 
                summary: about.summary || '', 
                image_url: about.image_url || '../assets/profile.png',
                site_name: siteName
              }),
            });
            state.data.about.site_name = siteName;
            renderSiteSettings();
            alert("Site name updated successfully! Refresh the page to see it in the navbar.");
          } catch (err) {
            alert("Failed to update site name: " + (err.message || "Unknown error"));
            console.error("Site name update error:", err);
          }
        });
      }
    }
  }
  
  // Load and apply colors from API
  async function loadColors() {
    try {
      const res = await fetch(`${API_BASE}/colors.php`);
      if (res.ok) {
        const colors = await res.json();
        applyColors(colors);
        // Setup editor only if authenticated (button will be visible)
        if (isAuthed) {
          setupColorEditor(colors);
        }
      } else {
        // If API fails, use defaults
        const defaultColors = {
          primary_color: '#0d6efd',
          secondary_color: '#6c757d',
          link_color: '#0d6efd',
          link_hover_color: '#0a58ca',
          body_text_color: '#212529',
          muted_text_color: '#6c757d',
          heading_text_color: '#212529'
        };
        applyColors(defaultColors);
        if (isAuthed) {
          setupColorEditor(defaultColors);
        }
      }
    } catch (err) {
      console.error('Failed to load colors:', err);
      // Use defaults on error
      const defaultColors = {
        primary_color: '#0d6efd',
        secondary_color: '#6c757d',
        link_color: '#0d6efd',
        link_hover_color: '#0a58ca',
        body_text_color: '#212529',
        muted_text_color: '#6c757d',
        heading_text_color: '#212529'
      };
      applyColors(defaultColors);
      if (isAuthed) {
        setupColorEditor(defaultColors);
      }
    }
  }
  
  // Convert hex to RGB
  function hexToRgb(hex) {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? `${parseInt(result[1], 16)}, ${parseInt(result[2], 16)}, ${parseInt(result[3], 16)}` : '30, 48, 243';
  }
  
  // Apply colors to the page using CSS variables
  function applyColors(colors) {
    const root = document.documentElement;
    const primary = colors.primary_color || '#0d6efd';
    const secondary = colors.secondary_color || '#6c757d';
    const link = colors.link_color || '#0d6efd';
    const linkHover = colors.link_hover_color || '#0a58ca';
    const bodyText = colors.body_text_color || '#212529';
    const headingText = colors.heading_text_color || '#212529';
    const mutedText = colors.muted_text_color || '#6c757d';
    
    root.style.setProperty('--bs-primary', primary);
    root.style.setProperty('--bs-primary-rgb', hexToRgb(primary));
    root.style.setProperty('--bs-secondary', secondary);
    root.style.setProperty('--bs-link-color', link);
    root.style.setProperty('--bs-link-hover-color', linkHover);
    root.style.setProperty('--bs-body-color', bodyText);
    root.style.setProperty('--bs-body-color-rgb', hexToRgb(bodyText));
    root.style.setProperty('--bs-heading-color', headingText);
    // Apply muted text color - override the hardcoded value in CSS
    const style = document.createElement('style');
    style.id = 'custom-muted-text-color';
    style.textContent = `.text-muted { color: ${mutedText} !important; }`;
    // Remove old style if exists
    const oldStyle = document.getElementById('custom-muted-text-color');
    if (oldStyle) oldStyle.remove();
    document.head.appendChild(style);
  }
  
  // Setup color editor modal
  function setupColorEditor(colors) {
    const editColorsBtn = document.getElementById("edit-colors-btn");
    if (!editColorsBtn) {
      console.warn('Edit Colors button not found');
      return;
    }
    
    const modalEl = document.getElementById("colorPaletteModal");
    if (!modalEl) {
      console.error('Color palette modal not found');
      return;
    }
    
    // Remove old listeners by checking if handler is already attached
    if (editColorsBtn.dataset.handlerAttached === 'true') {
      // Already set up, just update the colors reference
      editColorsBtn.dataset.colors = JSON.stringify(colors);
      return;
    }
    
    editColorsBtn.dataset.handlerAttached = 'true';
    editColorsBtn.dataset.colors = JSON.stringify(colors);
    
    editColorsBtn.addEventListener("click", () => {
      // Get fresh colors in case they were updated
      let currentColors = colors;
      try {
        const stored = editColorsBtn.dataset.colors;
        if (stored) currentColors = JSON.parse(stored);
      } catch (e) {
        // Use provided colors
      }
      
      const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
      
      // Set current colors
      document.getElementById("color-primary").value = currentColors.primary_color || '#0d6efd';
      document.getElementById("color-primary-hex").value = currentColors.primary_color || '#0d6efd';
      document.getElementById("color-secondary").value = currentColors.secondary_color || '#6c757d';
      document.getElementById("color-secondary-hex").value = currentColors.secondary_color || '#6c757d';
      document.getElementById("color-link").value = currentColors.link_color || '#0d6efd';
      document.getElementById("color-link-hex").value = currentColors.link_color || '#0d6efd';
      document.getElementById("color-link-hover").value = currentColors.link_hover_color || '#0a58ca';
      document.getElementById("color-link-hover-hex").value = currentColors.link_hover_color || '#0a58ca';
      document.getElementById("color-body-text").value = currentColors.body_text_color || '#212529';
      document.getElementById("color-body-text-hex").value = currentColors.body_text_color || '#212529';
      document.getElementById("color-heading-text").value = currentColors.heading_text_color || '#212529';
      document.getElementById("color-heading-text-hex").value = currentColors.heading_text_color || '#212529';
      document.getElementById("color-muted-text").value = currentColors.muted_text_color || '#6c757d';
      document.getElementById("color-muted-text-hex").value = currentColors.muted_text_color || '#6c757d';
      
      // Sync color picker with hex input
      const syncColorInputs = (colorPicker, hexInput) => {
        colorPicker.addEventListener("input", () => {
          hexInput.value = colorPicker.value;
        });
        hexInput.addEventListener("input", (e) => {
          const value = e.target.value;
          if (/^#[0-9A-Fa-f]{6}$/.test(value)) {
            colorPicker.value = value;
          }
        });
      };
      
      syncColorInputs(document.getElementById("color-primary"), document.getElementById("color-primary-hex"));
      syncColorInputs(document.getElementById("color-secondary"), document.getElementById("color-secondary-hex"));
      syncColorInputs(document.getElementById("color-link"), document.getElementById("color-link-hex"));
      syncColorInputs(document.getElementById("color-link-hover"), document.getElementById("color-link-hover-hex"));
      syncColorInputs(document.getElementById("color-body-text"), document.getElementById("color-body-text-hex"));
      syncColorInputs(document.getElementById("color-heading-text"), document.getElementById("color-heading-text-hex"));
      syncColorInputs(document.getElementById("color-muted-text"), document.getElementById("color-muted-text-hex"));
      
      modal.show();
    });
    
    // Save colors button
    const saveColorsBtn = document.getElementById("save-colors-btn");
    if (saveColorsBtn && !saveColorsBtn.dataset.handlerAttached) {
      saveColorsBtn.dataset.handlerAttached = "true";
      saveColorsBtn.addEventListener("click", async () => {
        const colors = {
          primary_color: document.getElementById("color-primary").value,
          secondary_color: document.getElementById("color-secondary").value,
          link_color: document.getElementById("color-link").value,
          link_hover_color: document.getElementById("color-link-hover").value,
          body_text_color: document.getElementById("color-body-text").value,
          heading_text_color: document.getElementById("color-heading-text").value,
          muted_text_color: document.getElementById("color-muted-text").value
        };
        
        try {
          await fetchJSON(`${API_BASE}/colors.php`, {
            method: "PUT",
            body: JSON.stringify(colors),
          });
          applyColors(colors);
          bootstrap.Modal.getInstance(document.getElementById("colorPaletteModal")).hide();
          alert("Colors updated successfully!");
        } catch (err) {
          alert("Failed to update colors: " + (err.message || "Unknown error"));
          console.error("Color update error:", err);
        }
      });
    }
  }

  function renderAbout() {
    const { about } = state.data;
    // Normalize image URL for display
    const profileImageUrl = about.image_url ? normalizeImagePath(about.image_url) : '../assets/profile.png';
    aboutSection.innerHTML = `
      <div class="card shadow border-0 rounded-4 mb-4">
        <div class="card-body p-5">
          <div class="d-flex flex-column flex-lg-row align-items-center">
            <div class="position-relative mb-4 mb-lg-0 me-lg-4">
              <img src="${profileImageUrl}" alt="Profile" class="rounded-circle" style="width:120px;height:120px;object-fit:cover;" onerror="this.onerror=null; this.src='../assets/profile.png';">
              ${isAuthed ? '<button class="btn btn-sm btn-outline-secondary position-absolute bottom-0 end-0 rounded-circle" id="edit-image" style="width:32px;height:32px;padding:0;" title="Edit image"><i class="bi bi-pencil"></i></button>' : ""}
            </div>
            <div class="flex-fill">
              <div class="d-flex align-items-center justify-content-between mb-2">
                <h2 class="fw-bolder mb-0 text-gradient">About</h2>
                ${isAuthed ? '<button class="btn btn-sm btn-outline-primary" id="edit-about">Edit Summary Text</button>' : ""}
              </div>
              <p class="text-muted mb-3">${escapeHtml(about.summary || "No summary set. Click 'Edit Summary Text' to add one.")}</p>
              <div class="row">
                <div class="col-md-6 mb-3">
                  <h5 class="fw-bold mb-2">Snapshot</h5>
                  <ul class="text-muted" id="about-snapshot-list">
                    ${(about.snapshot_details || [])
                      .map(
                        (item) =>
                          `<li class="mb-1 d-flex align-items-start justify-content-between">
                            <span>${escapeHtml(item.detail || '')}</span>
                            ${isAuthed ? `<div class="btn-group btn-group-sm ms-2">
                              <button class="btn btn-link text-primary p-0" data-action="edit-about-detail" data-id="${item.id}" data-category="snapshot" title="Edit"><i class="bi bi-pencil"></i></button>
                              <button class="btn btn-link text-danger p-0" data-action="delete-about" data-id="${item.id}" title="Delete"><i class="bi bi-trash"></i></button>
                            </div>` : ""}
                          </li>`
                      )
                      .join("")}
                  </ul>
                  ${isAuthed ? '<button class="btn btn-sm btn-outline-success" id="add-snapshot-detail"><i class="bi bi-plus-lg me-1"></i>Add Snapshot Item</button>' : ""}
                </div>
                <div class="col-md-6 mb-3">
                  <h5 class="fw-bold mb-2">Human Side</h5>
                  <ul class="text-muted" id="about-human-list">
                    ${(about.human_details || [])
                      .map(
                        (item) =>
                          `<li class="mb-1 d-flex align-items-start justify-content-between">
                            <span>${escapeHtml(item.detail || '')}</span>
                            ${isAuthed ? `<div class="btn-group btn-group-sm ms-2">
                              <button class="btn btn-link text-primary p-0" data-action="edit-about-detail" data-id="${item.id}" data-category="human" title="Edit"><i class="bi bi-pencil"></i></button>
                              <button class="btn btn-link text-danger p-0" data-action="delete-about" data-id="${item.id}" title="Delete"><i class="bi bi-trash"></i></button>
                            </div>` : ""}
                          </li>`
                      )
                      .join("")}
                  </ul>
                  ${isAuthed ? '<button class="btn btn-sm btn-outline-success" id="add-human-detail"><i class="bi bi-plus-lg me-1"></i>Add Human Side Item</button>' : ""}
                </div>
              </div>
              ${isAuthed ? `
              <div class="mt-3 pt-3 border-top">
                <div class="d-flex align-items-center justify-content-between mb-2">
                  <h5 class="fw-bold mb-0">Social Media Links</h5>
                  <button class="btn btn-sm btn-outline-primary" id="edit-social-links">
                    <i class="bi bi-pencil me-1"></i>Edit Links
                  </button>
                </div>
                <div class="d-flex flex-wrap gap-3" id="social-links-preview">
                  ${Object.keys(about.social_links || {}).length > 0 
                    ? Object.entries(about.social_links || {}).map(([platform, url]) => 
                        `<a href="${url}" target="_blank" class="text-decoration-none" title="${platform}">
                          <i class="bi bi-${platform === 'twitter' ? 'twitter' : platform === 'linkedin' ? 'linkedin' : platform === 'github' ? 'github' : platform === 'facebook' ? 'facebook' : platform === 'instagram' ? 'instagram' : platform === 'youtube' ? 'youtube' : 'link'} fs-4 text-gradient"></i>
                        </a>`
                      ).join('')
                    : '<p class="text-muted mb-0 small">No social media links added yet.</p>'
                  }
                </div>
              </div>
              ` : ''}
            </div>
          </div>
        </div>
      </div>
    `;

    if (isAuthed) {
      // Edit image button - clone to prevent duplicate listeners
      const editImageBtn = document.getElementById("edit-image");
      if (editImageBtn) {
        const newEditImageBtn = editImageBtn.cloneNode(true);
        editImageBtn.parentNode.replaceChild(newEditImageBtn, editImageBtn);
        newEditImageBtn.addEventListener("click", () => {
          const modal = new bootstrap.Modal(document.getElementById("editImageModal"));
          const input = document.getElementById("image-url-input");
          const preview = document.getElementById("image-preview-container");
          const dropZone = document.getElementById("drop-zone");
          const fileInput = document.getElementById("file-input");
          const uploadProgress = document.getElementById("upload-progress");
          const progressBar = document.getElementById("progress-bar");
          
          // Reset modal state
          input.value = about.image_url || '../assets/profile.png';
          updatePreview(input.value);
          uploadProgress.style.display = "none";
          progressBar.style.width = "0%";
          
          // Reset setup flag when modal opens
          dropZone.dataset.setup = 'false';
          
          // Setup drag and drop
          setupDragAndDrop(dropZone, fileInput, input, preview, uploadProgress, progressBar);
          
          // Setup file input change
          fileInput.onchange = (e) => {
            const file = e.target.files[0];
            if (file) {
              handleFileUpload(file, input, preview, uploadProgress, progressBar);
            }
          };
          
          // Setup URL input change
          input.oninput = () => {
            updatePreview(input.value);
          };
          
          modal.show();
        });
      }

      // Save image URL handler (set up once, works for all instances)
      const saveImageBtn = document.getElementById("save-image-url");
      if (saveImageBtn) {
        // Remove old listeners by cloning
        const newSaveBtn = saveImageBtn.cloneNode(true);
        saveImageBtn.parentNode.replaceChild(newSaveBtn, saveImageBtn);
        
        newSaveBtn.addEventListener("click", async () => {
          const imageUrl = document.getElementById("image-url-input").value.trim();
          if (!imageUrl) {
            alert("Please upload an image or enter an image URL");
            return;
          }
          try {
            await fetchJSON(`${API_BASE}/about.php`, {
              method: "PUT",
              body: JSON.stringify({ summary: about.summary, image_url: imageUrl }),
            });
            state.data.about.image_url = imageUrl;
            bootstrap.Modal.getInstance(document.getElementById("editImageModal")).hide();
            renderAbout();
          } catch (err) {
            alert("Failed to update image: " + (err.message || "Unknown error"));
            console.error("Image update error:", err);
          }
        });
      }

      // Edit about summary - clone to prevent duplicate listeners
      const editAboutBtn = document.getElementById("edit-about");
      if (editAboutBtn) {
        const newEditBtn = editAboutBtn.cloneNode(true);
        editAboutBtn.parentNode.replaceChild(newEditBtn, editAboutBtn);
        newEditBtn.addEventListener("click", () => {
          const modal = new bootstrap.Modal(document.getElementById("editAboutModal"));
          document.getElementById("about-summary-input").value = about.summary || "";
          modal.show();
        });
      }

      // Save about summary handler - clone to prevent duplicate listeners
      const saveAboutSummaryBtn = document.getElementById("save-about-summary");
      if (saveAboutSummaryBtn) {
        const newSaveBtn = saveAboutSummaryBtn.cloneNode(true);
        saveAboutSummaryBtn.parentNode.replaceChild(newSaveBtn, saveAboutSummaryBtn);
        newSaveBtn.addEventListener("click", async () => {
          const updated = document.getElementById("about-summary-input").value.trim();
          if (!updated) return;
          try {
            await fetchJSON(`${API_BASE}/about.php`, {
              method: "PUT",
              body: JSON.stringify({ summary: updated, image_url: about.image_url || '../assets/profile.png' }),
            });
            state.data.about.summary = updated;
            bootstrap.Modal.getInstance(document.getElementById("editAboutModal")).hide();
            renderAbout();
          } catch (err) {
            alert("Failed to update about: " + (err.message || "Unknown error"));
            console.error("About update error:", err);
          }
        });
      }

      // Add Snapshot Detail button
      const addSnapshotBtn = document.getElementById("add-snapshot-detail");
      if (addSnapshotBtn) {
        const newAddSnapshotBtn = addSnapshotBtn.cloneNode(true);
        addSnapshotBtn.parentNode.replaceChild(newAddSnapshotBtn, addSnapshotBtn);
        newAddSnapshotBtn.addEventListener("click", () => {
          const modal = new bootstrap.Modal(document.getElementById("editAboutDetailModal"));
          document.getElementById("edit-about-detail-title").textContent = "Add Snapshot Item";
          document.getElementById("about-detail-category").value = "snapshot";
          document.getElementById("about-detail-text").value = "";
          document.getElementById("save-about-detail").dataset.action = "add";
          document.getElementById("save-about-detail").dataset.id = "";
          modal.show();
        });
      }

      // Add Human Detail button
      const addHumanBtn = document.getElementById("add-human-detail");
      if (addHumanBtn) {
        const newAddHumanBtn = addHumanBtn.cloneNode(true);
        addHumanBtn.parentNode.replaceChild(newAddHumanBtn, addHumanBtn);
        newAddHumanBtn.addEventListener("click", () => {
          const modal = new bootstrap.Modal(document.getElementById("editAboutDetailModal"));
          document.getElementById("edit-about-detail-title").textContent = "Add Human Side Item";
          document.getElementById("about-detail-category").value = "human";
          document.getElementById("about-detail-text").value = "";
          document.getElementById("save-about-detail").dataset.action = "add";
          document.getElementById("save-about-detail").dataset.id = "";
          modal.show();
        });
      }

      // Edit/Delete about detail handlers
      aboutSection.querySelectorAll('[data-action="edit-about-detail"]').forEach((btn) => {
        const newBtn = btn.cloneNode(true);
        btn.parentNode.replaceChild(newBtn, btn);
        newBtn.addEventListener("click", async () => {
          const id = newBtn.dataset.id;
          const category = newBtn.dataset.category;
          const detail = about.details.find(d => String(d.id) === String(id));
          if (!detail) return;
          
          const modal = new bootstrap.Modal(document.getElementById("editAboutDetailModal"));
          document.getElementById("edit-about-detail-title").textContent = `Edit ${category === 'snapshot' ? 'Snapshot' : 'Human Side'} Item`;
          document.getElementById("about-detail-category").value = category;
          document.getElementById("about-detail-text").value = detail.detail || "";
          document.getElementById("save-about-detail").dataset.action = "edit";
          document.getElementById("save-about-detail").dataset.id = id;
          modal.show();
        });
      });

      aboutSection.querySelectorAll('[data-action="delete-about"]').forEach((btn) => {
        const newBtn = btn.cloneNode(true);
        btn.parentNode.replaceChild(newBtn, btn);
        newBtn.addEventListener("click", async () => {
          const id = newBtn.dataset.id;
          if (!confirm("Are you sure you want to delete this item?")) return;
          try {
            await fetchJSON(`${API_BASE}/about.php?id=${id}`, { method: "DELETE" });
            await loadData();
            renderAbout();
          } catch (err) {
            alert("Failed to delete item: " + (err.message || "Unknown error"));
            console.error("Delete item error:", err);
          }
        });
      });

      // Save about detail handler - set up once using a flag to prevent duplicates
      if (!window.aboutDetailHandlerAttached) {
        window.aboutDetailHandlerAttached = true;
        document.addEventListener("click", async (e) => {
          if (e.target && e.target.id === "save-about-detail") {
            const btn = e.target;
            const action = btn.dataset.action;
            const id = btn.dataset.id;
            const detail = document.getElementById("about-detail-text").value.trim();
            const category = document.getElementById("about-detail-category").value;
            
            if (!detail) {
              alert("Please enter detail text");
              return;
            }
            
            try {
              if (action === "add") {
                const res = await fetchJSON(`${API_BASE}/about.php`, {
                  method: "POST",
                  body: JSON.stringify({ detail, category }),
                });
                await loadData();
                renderAbout();
                const modal = bootstrap.Modal.getInstance(document.getElementById("editAboutDetailModal"));
                if (modal) modal.hide();
              } else if (action === "edit" && id) {
                await fetchJSON(`${API_BASE}/about.php?id=${id}`, {
                  method: "PUT",
                  body: JSON.stringify({ detail, category }),
                });
                await loadData();
                renderAbout();
                const modal = bootstrap.Modal.getInstance(document.getElementById("editAboutDetailModal"));
                if (modal) modal.hide();
              }
            } catch (err) {
              alert("Failed to save item: " + (err.message || "Unknown error"));
              console.error("Save item error:", err);
            }
          }
        });
      }

      // Edit social links button
      const editSocialBtn = document.getElementById("edit-social-links");
      if (editSocialBtn) {
        const newEditSocialBtn = editSocialBtn.cloneNode(true);
        editSocialBtn.parentNode.replaceChild(newEditSocialBtn, editSocialBtn);
        newEditSocialBtn.addEventListener("click", async () => {
          try {
            const socialLinks = await fetchJSON(`${API_BASE}/social.php`);
            const modal = new bootstrap.Modal(document.getElementById("editSocialModal"));
            
            document.getElementById("social-twitter").value = socialLinks.twitter || "";
            document.getElementById("social-linkedin").value = socialLinks.linkedin || "";
            document.getElementById("social-github").value = socialLinks.github || "";
            document.getElementById("social-facebook").value = socialLinks.facebook || "";
            document.getElementById("social-instagram").value = socialLinks.instagram || "";
            document.getElementById("social-youtube").value = socialLinks.youtube || "";
            
            const saveBtn = document.getElementById("save-social-links");
            const newSaveBtn = saveBtn.cloneNode(true);
            saveBtn.parentNode.replaceChild(newSaveBtn, saveBtn);
            
            newSaveBtn.addEventListener("click", async () => {
              const links = {
                twitter: document.getElementById("social-twitter").value.trim(),
                linkedin: document.getElementById("social-linkedin").value.trim(),
                github: document.getElementById("social-github").value.trim(),
                facebook: document.getElementById("social-facebook").value.trim(),
                instagram: document.getElementById("social-instagram").value.trim(),
                youtube: document.getElementById("social-youtube").value.trim(),
              };
              
              // Remove empty links
              Object.keys(links).forEach(key => {
                if (!links[key]) delete links[key];
              });
              
              try {
                await fetchJSON(`${API_BASE}/social.php`, {
                  method: "PUT",
                  body: JSON.stringify(links),
                });
                await loadData();
                renderAbout();
                modal.hide();
              } catch (err) {
                alert("Failed to update social links: " + (err.message || "Unknown error"));
              }
            });
            
            modal.show();
          } catch (err) {
            alert("Failed to load social links: " + (err.message || "Unknown error"));
          }
        });
      }
    }
  }

  function renderSkills() {
    const { skills } = state.data;
    // Separate languages from technical skills
    const allSkillsFlat = flattenSkills(skills);
    const technicalSkillsFlat = allSkillsFlat.filter(s => s.category.toLowerCase() !== 'languages');
    const languagesFlat = allSkillsFlat.filter(s => s.category.toLowerCase() === 'languages');
    
    // Group technical skills (excluding languages)
    const technicalSkillsGrouped = groupSkills(technicalSkillsFlat);
    
    // Get unique categories for dropdown (excluding languages)
    const categoryOptions = [...new Set(technicalSkillsFlat.map(s => s.category))]
      .map(cat => `<option value="${cat}">${cat}</option>`).join("");
    const hasCategories = categoryOptions.length > 0;
    
    skillsSection.innerHTML = `
      <div class="d-flex align-items-center justify-content-between mb-3">
        <h2 class="fw-bolder text-gradient mb-0">Technical Skills</h2>
        ${
          isAuthed
            ? `<div class="d-flex gap-2 flex-wrap">
                <select class="form-select form-select-sm" id="skill-category-select" style="min-width: 150px; ${!hasCategories ? 'display: none;' : ''}">
                  ${categoryOptions || '<option value="">Select or add category</option>'}
                </select>
                <input class="form-control form-control-sm" id="skill-category-new" type="text" placeholder="New category" style="min-width: 120px; ${hasCategories ? 'display: none;' : ''}" />
                <input class="form-control form-control-sm" id="skill-input" type="text" placeholder="Add skill" style="min-width: 150px;" />
                <button class="btn btn-sm btn-outline-secondary" id="toggle-category-btn" title="Add new category"><i class="bi bi-plus-circle"></i></button>
                <button class="btn btn-sm btn-outline-success" id="add-skill-btn"><i class="bi bi-plus-lg"></i></button>
              </div>`
            : ""
        }
      </div>
      <div class="row row-cols-1 row-cols-md-2 g-4">
        ${technicalSkillsGrouped
          .map(
            (skillGroup, groupIdx) => `
              <div class="col">
                <div class="card shadow border-0 rounded-4 h-100">
                  <div class="card-body p-4">
                    <div class="d-flex justify-content-between align-items-center mb-3">
                      <h5 class="mb-0">${escapeHtml(skillGroup.category)}</h5>
                      ${
                        isAuthed
                          ? `<button class="btn btn-sm btn-link text-danger" data-action="delete-skill-category" data-category="${escapeHtml(skillGroup.category)}"><i class="bi bi-trash"></i></button>`
                          : ""
                      }
                    </div>
                    <div class="d-flex flex-wrap gap-2" data-skill-group="${groupIdx}">
                      ${skillGroup.items
                        .map(
                          (item) => `
                            <span class="badge bg-light text-dark border">
                              ${escapeHtml(item.item)}
                              ${
                                isAuthed
                                  ? `<button class="btn btn-link btn-sm text-primary p-0 ms-1 align-baseline" data-action="edit-skill" data-id="${item.id}" data-category="${escapeHtml(skillGroup.category)}" data-item="${escapeHtml(item.item)}" title="Edit skill"><i class="bi bi-pencil"></i></button>
                                  <button class="btn btn-link btn-sm text-danger p-0 ms-1 align-baseline" data-action="delete-skill" data-id="${item.id}" title="Delete skill"><i class="bi bi-x-lg"></i></button>`
                                  : ""
                              }
                            </span>`
                        )
                        .join("")}
                    </div>
                  </div>
                </div>
              </div>`
          )
          .join("")}
      </div>
    `;
    
    // Render Languages section separately
    const languagesGrouped = languagesFlat.length > 0 ? [{ category: 'Languages', items: languagesFlat }] : [];
    languagesSection.innerHTML = `
      <div class="d-flex align-items-center justify-content-between mb-3">
        <h2 class="fw-bolder text-gradient mb-0">Languages</h2>
        ${
          isAuthed
            ? `<div class="d-flex gap-2 flex-wrap">
                <input class="form-control form-control-sm" id="language-input" type="text" placeholder="Add language (e.g., JavaScript, Python)" style="min-width: 200px;" />
                <button class="btn btn-sm btn-outline-success" id="add-language-btn"><i class="bi bi-plus-lg"></i> Add</button>
              </div>`
            : ""
        }
      </div>
      <div class="d-flex flex-wrap gap-2">
        ${languagesGrouped.length > 0 ? languagesGrouped[0].items
          .map(
            (item) => `
              <span class="badge bg-light text-dark border">
                ${escapeHtml(item.item)}
                ${
                  isAuthed
                    ? `<button class="btn btn-link btn-sm text-primary p-0 ms-1 align-baseline" data-action="edit-skill" data-id="${item.id}" data-category="Languages" data-item="${escapeHtml(item.item)}" title="Edit language"><i class="bi bi-pencil"></i></button>
                    <button class="btn btn-link btn-sm text-danger p-0 ms-1 align-baseline" data-action="delete-skill" data-id="${item.id}" title="Delete language"><i class="bi bi-x-lg"></i></button>`
                    : ""
                }
              </span>`
          )
          .join("") : '<p class="text-muted">No languages added yet. Use the input above to add programming languages.</p>'}
      </div>
    `;

    if (isAuthed) {
      // Toggle between select dropdown and new category input - clone to prevent duplicates
      const toggleCategoryBtn = document.getElementById("toggle-category-btn");
      const categorySelect = document.getElementById("skill-category-select");
      const categoryNewInput = document.getElementById("skill-category-new");
      
      if (toggleCategoryBtn && categorySelect && categoryNewInput) {
        const newToggleBtn = toggleCategoryBtn.cloneNode(true);
        toggleCategoryBtn.parentNode.replaceChild(newToggleBtn, toggleCategoryBtn);
        newToggleBtn.addEventListener("click", () => {
          const isShowingNew = categoryNewInput.style.display !== "none";
          if (isShowingNew) {
            categoryNewInput.style.display = "none";
            categorySelect.style.display = "block";
            newToggleBtn.innerHTML = '<i class="bi bi-plus-circle"></i>';
            newToggleBtn.title = "Add new category";
          } else {
            categoryNewInput.style.display = "block";
            categorySelect.style.display = "none";
            categoryNewInput.value = "";
            categoryNewInput.focus();
            newToggleBtn.innerHTML = '<i class="bi bi-x-lg"></i>';
            newToggleBtn.title = "Cancel";
          }
        });
      }

      // Add skill button - clone to prevent duplicates
      const addBtn = document.getElementById("add-skill-btn");
      if (addBtn) {
        const newAddBtn = addBtn.cloneNode(true);
        addBtn.parentNode.replaceChild(newAddBtn, addBtn);
        newAddBtn.addEventListener("click", async () => {
          let category = "";
          // Check if new category input is visible
          if (categoryNewInput && categoryNewInput.style.display !== "none" && categoryNewInput.offsetParent !== null) {
            category = categoryNewInput.value.trim();
          } else if (categorySelect && categorySelect.style.display !== "none" && categorySelect.offsetParent !== null) {
            category = categorySelect.value.trim();
          }
          const value = document.getElementById("skill-input").value.trim();
          if (!category || !value) {
            alert("Please enter both a category and a skill. If no categories exist, click the + button to add a new category first.");
            return;
          }
          try {
            const res = await fetchJSON(`${API_BASE}/skills.php`, {
              method: "POST",
              body: JSON.stringify({ category, item: value }),
            });
            // refresh skill list from API to keep IDs in sync
            await refreshSkills();
            renderSkills();
            document.getElementById("skill-input").value = "";
            if (categoryNewInput) {
              categoryNewInput.value = "";
              categoryNewInput.style.display = "none";
              if (categorySelect) categorySelect.style.display = "block";
              const toggleBtn = document.getElementById("toggle-category-btn");
              if (toggleBtn) {
                toggleBtn.innerHTML = '<i class="bi bi-plus-circle"></i>';
                toggleBtn.title = "Add new category";
              }
            }
          } catch (err) {
            alert("Failed to add skill: " + (err.message || "Unknown error"));
          }
        });
      }

      skillsSection.querySelectorAll('[data-action="edit-skill"]').forEach((btn) =>
        btn.addEventListener("click", () => {
          const id = btn.dataset.id;
          const category = btn.dataset.category;
          const item = btn.dataset.item;
          if (!id) {
            alert("Error: Skill ID is missing");
            return;
          }
          showEditSkillModal(id, category, item);
        })
      );

      skillsSection.querySelectorAll('[data-action="delete-skill"]').forEach((btn) =>
        btn.addEventListener("click", async () => {
          const id = btn.dataset.id;
          try {
            await fetchJSON(`${API_BASE}/skills.php?id=${id}`, { method: "DELETE" });
            await refreshSkills();
            renderSkills();
          } catch (err) {
            alert("Failed to delete skill");
          }
        })
      );

      skillsSection.querySelectorAll('[data-action="delete-skill-category"]').forEach((btn) =>
        btn.addEventListener("click", async () => {
          const category = btn.dataset.category;
          try {
            await fetchJSON(`${API_BASE}/skills.php?category=${encodeURIComponent(category)}`, { method: "DELETE" });
            await refreshSkills();
            renderSkills();
          } catch (err) {
            alert("Failed to delete category");
          }
        })
      );
    }
    
    // Languages section event handlers
    if (isAuthed && languagesSection) {
      // Add language button
      const addLanguageBtn = document.getElementById("add-language-btn");
      if (addLanguageBtn) {
        const newAddLangBtn = addLanguageBtn.cloneNode(true);
        addLanguageBtn.parentNode.replaceChild(newAddLangBtn, addLanguageBtn);
        newAddLangBtn.addEventListener("click", async () => {
          const value = document.getElementById("language-input").value.trim();
          if (!value) {
            alert("Please enter a language");
            return;
          }
          try {
            const res = await fetchJSON(`${API_BASE}/skills.php`, {
              method: "POST",
              body: JSON.stringify({ category: "Languages", item: value }),
            });
            await refreshSkills();
            renderSkills();
            document.getElementById("language-input").value = "";
          } catch (err) {
            alert("Failed to add language: " + (err.message || "Unknown error"));
          }
        });
      }
      
      // Edit/Delete language handlers (same as skills)
      languagesSection.querySelectorAll('[data-action="edit-skill"]').forEach((btn) => {
        const newBtn = btn.cloneNode(true);
        btn.parentNode.replaceChild(newBtn, btn);
        newBtn.addEventListener("click", () => {
          const id = newBtn.dataset.id;
          const category = newBtn.dataset.category;
          const item = newBtn.dataset.item;
          if (!id) {
            alert("Error: Language ID is missing");
            return;
          }
          showEditSkillModal(id, category, item);
        });
      });
      
      languagesSection.querySelectorAll('[data-action="delete-skill"]').forEach((btn) => {
        const newBtn = btn.cloneNode(true);
        btn.parentNode.replaceChild(newBtn, btn);
        newBtn.addEventListener("click", async () => {
          const id = newBtn.dataset.id;
          try {
            await fetchJSON(`${API_BASE}/skills.php?id=${id}`, { method: "DELETE" });
            await refreshSkills();
            renderSkills();
          } catch (err) {
            alert("Failed to delete language");
          }
        });
      });
    }
  }

  async function refreshSkills() {
    const res = await fetchJSON(`${API_BASE}/skills.php`);
    state.data.skills = groupSkills(res.skills || []);
  }

  function showEditSkillModal(skillId, currentCategory, currentItem) {
    if (!skillId) {
      alert("Error: Skill ID is required");
      return;
    }
    
    const modal = new bootstrap.Modal(document.getElementById("editSkillModal"));
    const categorySelect = document.getElementById("edit-skill-category-select");
    const categoryNewInput = document.getElementById("edit-skill-category-new");
    const itemInput = document.getElementById("edit-skill-item-input");
    
    if (!categorySelect || !categoryNewInput || !itemInput) {
      alert("Error: Modal elements not found");
      return;
    }
    
    // Populate category dropdown with existing categories (escape HTML)
    const categoryOptions = state.data.skills.map(s => {
      const escapedCategory = escapeHtml(s.category);
      return `<option value="${escapedCategory.replace(/"/g, '&quot;')}">${escapedCategory}</option>`;
    }).join("");
    categorySelect.innerHTML = `<option value="">Select category</option>${categoryOptions}`;
    categorySelect.value = currentCategory || "";
    
    // Set current values (handle null/undefined)
    categoryNewInput.value = "";
    itemInput.value = currentItem || "";
    
    // Remove old listener and add new one
    const saveBtn = document.getElementById("save-skill-edit");
    const newSaveBtn = saveBtn.cloneNode(true);
    saveBtn.parentNode.replaceChild(newSaveBtn, saveBtn);
    
    newSaveBtn.addEventListener("click", async () => {
      let category = "";
      if (categoryNewInput.value.trim()) {
        category = categoryNewInput.value.trim();
      } else {
        category = categorySelect.value.trim();
      }
      const item = itemInput.value.trim();
      
      if (!category || !item) {
        alert("Please enter both a category and a skill name");
        return;
      }
      
      try {
        await fetchJSON(`${API_BASE}/skills.php?id=${skillId}`, {
          method: "PUT",
          body: JSON.stringify({ category, item }),
        });
        await refreshSkills();
        modal.hide();
        renderSkills();
      } catch (err) {
        alert("Failed to update skill: " + (err.message || "Unknown error"));
      }
    });
    
    modal.show();
  }

  function renderProjects() {
    const { projects } = state.data;
    projectsSection.innerHTML = `
      <div class="d-flex align-items-center justify-content-between mb-3">
        <h2 class="fw-bolder text-gradient mb-0">Projects</h2>
        ${isAuthed ? '<button class="btn btn-sm btn-outline-success" id="add-project"><i class="bi bi-plus-lg me-1"></i>Add</button>' : ""}
      </div>
      <div class="row gx-4 gy-4">
        ${projects
          .map(
            (project) => `
              <div class="col-lg-6">
                <div class="card overflow-hidden shadow border-0 rounded-4 h-100">
                  <div class="card-body p-0 d-flex flex-column">
                    <img src="${escapeHtml(project.image_url || '')}" class="w-100" style="height:220px;object-fit:cover;" alt="${escapeHtml(project.title || '')}">
                    <div class="p-4 flex-fill d-flex flex-column">
                      <div class="d-flex justify-content-between align-items-start mb-2">
                        <h4 class="fw-bolder mb-0">${escapeHtml(project.title || '')}</h4>
                        ${
                          isAuthed
                            ? `<div class="btn-group btn-group-sm">
                                <button class="btn btn-outline-primary" data-action="edit-project" data-id="${project.id}">Edit</button>
                                <button class="btn btn-outline-danger" data-action="delete-project" data-id="${project.id}">Delete</button>
                              </div>`
                            : ""
                        }
                      </div>
                      <p class="text-muted mb-2">${escapeHtml(project.description || '')}</p>
                      <p class="small text-uppercase text-secondary fw-bold mb-0">${escapeHtml(project.tech || '')}</p>
                    </div>
                  </div>
                </div>
              </div>`
          )
          .join("")}
      </div>
    `;

    if (isAuthed) {
      // Add project button - clone to prevent duplicates
      const addBtn = document.getElementById("add-project");
      if (addBtn) {
        const newAddBtn = addBtn.cloneNode(true);
        addBtn.parentNode.replaceChild(newAddBtn, addBtn);
        newAddBtn.addEventListener("click", () => {
          showProjectModal(null, async (project) => {
            try {
              const res = await fetchJSON(`${API_BASE}/projects.php`, {
                method: "POST",
                body: JSON.stringify(project),
              });
              state.data.projects.unshift(res.project);
              renderProjects();
            } catch (err) {
              alert("Failed to add project");
            }
          });
        });
      }

      projectsSection.querySelectorAll('[data-action="delete-project"]').forEach((btn) =>
        btn.addEventListener("click", async () => {
          const id = btn.dataset.id;
          try {
            await fetchJSON(`${API_BASE}/projects.php?id=${id}`, { method: "DELETE" });
            state.data.projects = state.data.projects.filter((p) => String(p.id) !== String(id));
            renderProjects();
          } catch (err) {
            alert("Failed to delete project");
          }
        })
      );

      projectsSection.querySelectorAll('[data-action="edit-project"]').forEach((btn) =>
        btn.addEventListener("click", () => {
          const id = btn.dataset.id;
          const existing = state.data.projects.find((p) => String(p.id) === String(id));
          showProjectModal(existing, async (project) => {
            try {
              const res = await fetchJSON(`${API_BASE}/projects.php?id=${id}`, {
                method: "PUT",
                body: JSON.stringify(project),
              });
              state.data.projects = state.data.projects.map((p) => (String(p.id) === String(id) ? res.project : p));
              renderProjects();
            } catch (err) {
              alert("Failed to update project");
            }
          });
        })
      );
    }
  }

  function showProjectModal(existing = null, callback) {
    const modal = new bootstrap.Modal(document.getElementById("projectModal"));
    const titleEl = document.getElementById("project-modal-title");
    const titleInput = document.getElementById("project-title-input");
    const descInput = document.getElementById("project-description-input");
    const techInput = document.getElementById("project-tech-input");
    const imageInput = document.getElementById("project-image-input");
    
    if (existing) {
      titleEl.textContent = "Edit Project";
      titleInput.value = existing.title || "";
      descInput.value = existing.description || "";
      techInput.value = existing.tech || "";
      imageInput.value = existing.image_url || "";
    } else {
      titleEl.textContent = "Add Project";
      titleInput.value = "";
      descInput.value = "";
      techInput.value = "";
      imageInput.value = "";
    }
    
    // Remove old listener and add new one
    const saveBtn = document.getElementById("save-project");
    const newSaveBtn = saveBtn.cloneNode(true);
    saveBtn.parentNode.replaceChild(newSaveBtn, saveBtn);
    
    newSaveBtn.addEventListener("click", () => {
      const title = titleInput.value.trim();
      const description = descInput.value.trim();
      if (!title || !description) {
        alert("Title and description are required");
        return;
      }
      const project = {
        title,
        description,
        tech: techInput.value.trim(),
        image_url: imageInput.value.trim() || "https://dummyimage.com/600x400/000/fff",
      };
      modal.hide();
      callback(project);
    });
    
    modal.show();
  }

  function renderEducation() {
    const { education, certifications } = state.data;
    educationSection.innerHTML = `
      <div class="d-flex align-items-center justify-content-between mb-3">
        <h2 class="fw-bolder text-gradient mb-0">Education & Certifications</h2>
        ${
          isAuthed
            ? `<div class="btn-group btn-group-sm">
                <button class="btn btn-outline-success" id="add-education"><i class="bi bi-plus-lg me-1"></i>Education</button>
                <button class="btn btn-outline-secondary" id="add-cert"><i class="bi bi-plus-lg me-1"></i>Certification</button>
              </div>`
            : ""
        }
      </div>
      <div class="row g-4">
        <div class="col-lg-6">
          <div class="card shadow border-0 rounded-4 h-100">
            <div class="card-body p-4">
              <h5 class="fw-bold mb-3">Education</h5>
              ${(education || [])
                .map(
                  (edu) => `
                    <div class="mb-3 pb-3 border-bottom">
                      <div class="d-flex justify-content-between align-items-center">
                        <div>
                          <div class="text-primary fw-bolder">${edu.year_label || ""}</div>
                          <div class="fw-bold">${escapeHtml(edu.title || '')}</div>
                          <div class="text-muted">${escapeHtml(edu.org || '')}</div>
                        </div>
                        ${
                          isAuthed
                            ? `<div class="btn-group btn-group-sm">
                                <button class="btn btn-outline-primary" data-action="edit-edu" data-id="${edu.id}">Edit</button>
                                <button class="btn btn-outline-danger" data-action="delete-edu" data-id="${edu.id}">Delete</button>
                              </div>`
                            : ""
                        }
                      </div>
                      <p class="text-muted mb-0 small">${escapeHtml(edu.details || '')}</p>
                    </div>`
                )
                .join("")}
              ${education.length === 0 ? '<p class="text-muted">No education added yet.</p>' : ""}
            </div>
          </div>
        </div>
        <div class="col-lg-6">
          <div class="card shadow border-0 rounded-4 h-100">
            <div class="card-body p-4">
              <h5 class="fw-bold mb-3">Certifications</h5>
              ${(certifications || [])
                .map(
                  (cert) => `
                    <div class="mb-3 pb-3 border-bottom">
                      <div class="d-flex justify-content-between align-items-center">
                        <div>
                          <div class="text-secondary fw-bolder">${cert.year_label || ""}</div>
                          <div class="fw-bold">${escapeHtml(cert.title || '')}</div>
                          <div class="text-muted">${escapeHtml(cert.org || '')}</div>
                        </div>
                        ${
                          isAuthed
                            ? `<div class="btn-group btn-group-sm">
                                <button class="btn btn-outline-primary" data-action="edit-cert" data-id="${cert.id}">Edit</button>
                                <button class="btn btn-outline-danger" data-action="delete-cert" data-id="${cert.id}">Delete</button>
                              </div>`
                            : ""
                        }
                      </div>
                      <p class="text-muted mb-0 small">${escapeHtml(cert.details || '')}</p>
                    </div>`
                )
                .join("")}
              ${certifications.length === 0 ? '<p class="text-muted">No certifications added yet.</p>' : ""}
            </div>
          </div>
        </div>
      </div>
    `;

    if (isAuthed) {
      // Add education button - clone to prevent duplicates
      const addEdu = document.getElementById("add-education");
      if (addEdu) {
        const newAddEdu = addEdu.cloneNode(true);
        addEdu.parentNode.replaceChild(newAddEdu, addEdu);
        newAddEdu.addEventListener("click", () => {
          showEducationModal(null, async (edu) => {
            try {
              const res = await fetchJSON(`${API_BASE}/education.php`, {
                method: "POST",
                body: JSON.stringify(edu),
              });
              state.data.education.unshift(res.education);
              renderEducation();
            } catch (err) {
              alert("Failed to add education");
            }
          });
        });
      }

      // Add certification button - clone to prevent duplicates
      const addCert = document.getElementById("add-cert");
      if (addCert) {
        const newAddCert = addCert.cloneNode(true);
        addCert.parentNode.replaceChild(newAddCert, addCert);
        newAddCert.addEventListener("click", () => {
          showCertificationModal(null, async (cert) => {
            try {
              const res = await fetchJSON(`${API_BASE}/certifications.php`, {
                method: "POST",
                body: JSON.stringify(cert),
              });
              state.data.certifications.unshift(res.certification || res);
              renderEducation();
            } catch (err) {
              alert("Failed to add certification");
            }
          });
        });
      }

      educationSection.querySelectorAll('[data-action="delete-edu"]').forEach((btn) =>
        btn.addEventListener("click", async () => {
          const id = btn.dataset.id;
          try {
            await fetchJSON(`${API_BASE}/education.php?id=${id}`, { method: "DELETE" });
            state.data.education = state.data.education.filter((e) => String(e.id) !== String(id));
            renderEducation();
          } catch (err) {
            alert("Failed to delete education");
          }
        })
      );
      educationSection.querySelectorAll('[data-action="edit-edu"]').forEach((btn) =>
        btn.addEventListener("click", () => {
          const id = btn.dataset.id;
          const existing = state.data.education.find((e) => String(e.id) === String(id));
          showEducationModal(existing, async (edu) => {
            try {
              const res = await fetchJSON(`${API_BASE}/education.php?id=${id}`, {
                method: "PUT",
                body: JSON.stringify(edu),
              });
              state.data.education = state.data.education.map((e) => (String(e.id) === String(id) ? res.education : e));
              renderEducation();
            } catch (err) {
              alert("Failed to update education");
            }
          });
        })
      );

      educationSection.querySelectorAll('[data-action="delete-cert"]').forEach((btn) =>
        btn.addEventListener("click", async () => {
          const id = btn.dataset.id;
          try {
            await fetchJSON(`${API_BASE}/certifications.php?id=${id}`, { method: "DELETE" });
            state.data.certifications = state.data.certifications.filter((c) => String(c.id) !== String(id));
            renderEducation();
          } catch (err) {
            alert("Failed to delete certification");
          }
        })
      );
      educationSection.querySelectorAll('[data-action="edit-cert"]').forEach((btn) =>
        btn.addEventListener("click", () => {
          const id = btn.dataset.id;
          const existing = state.data.certifications.find((c) => String(c.id) === String(id));
          showCertificationModal(existing, async (cert) => {
            try {
              const res = await fetchJSON(`${API_BASE}/certifications.php?id=${id}`, {
                method: "PUT",
                body: JSON.stringify(cert),
              });
              state.data.certifications = state.data.certifications.map((c) => (String(c.id) === String(id) ? res.certification : c));
              renderEducation();
            } catch (err) {
              alert("Failed to update certification");
            }
          });
        })
      );
    }
  }

  function showEducationModal(existing = null, callback) {
    const modal = new bootstrap.Modal(document.getElementById("educationModal"));
    const titleEl = document.getElementById("education-modal-title");
    const titleInput = document.getElementById("edu-title-input");
    const orgInput = document.getElementById("edu-org-input");
    const yearInput = document.getElementById("edu-year-input");
    const detailsInput = document.getElementById("edu-details-input");
    
    if (existing) {
      titleEl.textContent = "Edit Education";
      titleInput.value = existing.title || "";
      orgInput.value = existing.org || "";
      yearInput.value = existing.year_label || "";
      detailsInput.value = existing.details || "";
    } else {
      titleEl.textContent = "Add Education";
      titleInput.value = "";
      orgInput.value = "";
      yearInput.value = "";
      detailsInput.value = "";
    }
    
    const saveBtn = document.getElementById("save-education");
    const newSaveBtn = saveBtn.cloneNode(true);
    saveBtn.parentNode.replaceChild(newSaveBtn, saveBtn);
    
    newSaveBtn.addEventListener("click", () => {
      const title = titleInput.value.trim();
      if (!title) {
        alert("Title is required");
        return;
      }
      const edu = {
        title,
        org: orgInput.value.trim(),
        year_label: yearInput.value.trim(),
        details: detailsInput.value.trim(),
      };
      modal.hide();
      callback(edu);
    });
    
    modal.show();
  }

  function showCertificationModal(existing = null, callback) {
    const modal = new bootstrap.Modal(document.getElementById("certificationModal"));
    const titleEl = document.getElementById("certification-modal-title");
    const titleInput = document.getElementById("cert-title-input");
    const orgInput = document.getElementById("cert-org-input");
    const yearInput = document.getElementById("cert-year-input");
    const detailsInput = document.getElementById("cert-details-input");
    
    if (existing) {
      titleEl.textContent = "Edit Certification";
      titleInput.value = existing.title || "";
      orgInput.value = existing.org || "";
      yearInput.value = existing.year_label || "";
      detailsInput.value = existing.details || "";
    } else {
      titleEl.textContent = "Add Certification";
      titleInput.value = "";
      orgInput.value = "";
      yearInput.value = "";
      detailsInput.value = "";
    }
    
    const saveBtn = document.getElementById("save-certification");
    const newSaveBtn = saveBtn.cloneNode(true);
    saveBtn.parentNode.replaceChild(newSaveBtn, saveBtn);
    
    newSaveBtn.addEventListener("click", () => {
      const title = titleInput.value.trim();
      if (!title) {
        alert("Title is required");
        return;
      }
      const cert = {
        title,
        org: orgInput.value.trim(),
        year_label: yearInput.value.trim(),
        details: detailsInput.value.trim(),
      };
      modal.hide();
      callback(cert);
    });
    
    modal.show();
  }

  // Helper function to normalize image URL path
  function normalizeImagePath(url) {
    if (!url) return url;
    // If URL is already absolute or starts with http/https, return as is
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('//')) {
      return url;
    }
    // If we're in the dynamic folder and the path starts with 'uploads/', prepend '../'
    if (window.location.pathname.includes('/dynamic/') && url.startsWith('uploads/')) {
      return '../' + url;
    }
    // Otherwise return as is
    return url;
  }

  // Helper function to update image preview
  function updatePreview(imageUrl) {
    const preview = document.getElementById("image-preview-container");
    if (imageUrl && imageUrl.trim()) {
      const normalizedUrl = normalizeImagePath(imageUrl);
      preview.innerHTML = `<img src="${normalizedUrl}" alt="Preview" style="max-width:300px;max-height:300px;border-radius:8px;object-fit:cover;" onerror="this.onerror=null; this.parentElement.innerHTML='<p class=\\'text-danger small\\'>Failed to load image</p>'">`;
    } else {
      preview.innerHTML = '<p class="text-muted small">Preview will appear here</p>';
    }
  }

  // Setup drag and drop functionality
  function setupDragAndDrop(dropZone, fileInput, urlInput, preview, uploadProgress, progressBar) {
    // Check if already set up (using data attribute)
    if (dropZone.dataset.setup === 'true') {
      return; // Already set up, skip
    }
    dropZone.dataset.setup = 'true';
    
    // Store handlers
    const handlers = {
      preventDefaults: (e) => {
        e.preventDefault();
        e.stopPropagation();
      },
      highlight: () => dropZone.classList.add('dragover'),
      unhighlight: () => dropZone.classList.remove('dragover'),
      handleDrop: (e) => {
        const dt = e.dataTransfer;
        const files = dt.files;
        if (files.length > 0) {
          handleFileUpload(files[0], urlInput, preview, uploadProgress, progressBar);
        }
      },
      handleClick: () => fileInput.click()
    };

    // Prevent bubbling from the invisible file input to the drop zone
    fileInput.addEventListener('click', (e) => {
      e.stopPropagation();
    });

    // Prevent default drag behaviors
    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
      dropZone.addEventListener(eventName, handlers.preventDefaults, false);
    });

    // Highlight drop zone when item is dragged over it
    ['dragenter', 'dragover'].forEach(eventName => {
      dropZone.addEventListener(eventName, handlers.highlight, false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
      dropZone.addEventListener(eventName, handlers.unhighlight, false);
    });

    // Handle dropped files
    dropZone.addEventListener('drop', handlers.handleDrop, false);

    // Click to browse
    dropZone.addEventListener('click', handlers.handleClick, false);
  }

  // Handle file upload
  async function handleFileUpload(file, urlInput, preview, uploadProgress, progressBar) {
    // Validate file type
    if (!file.type.startsWith('image/')) {
      alert('Please select an image file');
      return;
    }

    // Validate file size (5MB)
    if (file.size > 5 * 1024 * 1024) {
      alert('File size must be less than 5MB');
      return;
    }

    // Show preview immediately
    const reader = new FileReader();
    reader.onload = (e) => {
      preview.innerHTML = `<img src="${e.target.result}" alt="Preview" style="max-width:300px;max-height:300px;border-radius:8px;object-fit:cover;">`;
    };
    reader.readAsDataURL(file);

    // Show upload progress
    uploadProgress.style.display = "block";
    progressBar.style.width = "30%";

    try {
      // Upload file
      const formData = new FormData();
      formData.append('file', file);

      const response = await fetch(`${API_BASE}/upload.php`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
        },
        body: formData,
      });

      progressBar.style.width = "80%";

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Upload failed');
      }

      const result = await response.json();
      progressBar.style.width = "100%";

      // Update URL input with uploaded file path
      urlInput.value = result.url;
      
      // Update preview with uploaded image
      setTimeout(() => {
        updatePreview(result.url);
        uploadProgress.style.display = "none";
        progressBar.style.width = "0%";
      }, 500);

    } catch (err) {
      console.error('Upload error:', err);
      alert(err.message || 'Failed to upload image');
      uploadProgress.style.display = "none";
      progressBar.style.width = "0%";
      preview.innerHTML = '<p class="text-danger small">Upload failed. Please try again.</p>';
    }
  }

  // Clear modal inputs when modals are closed
  document.querySelectorAll('.modal').forEach(modalEl => {
    modalEl.addEventListener('hidden.bs.modal', () => {
      modalEl.querySelectorAll('input[type="text"], textarea').forEach(input => {
        if (input.id !== 'image-url-input') { // Don't clear image URL input
          input.value = '';
        }
      });
      // Reset select dropdowns (except edit skill modal which repopulates on open)
      modalEl.querySelectorAll('select').forEach(select => {
        if (select.id !== 'edit-skill-category-select') {
          select.selectedIndex = 0;
        }
      });
      // Reset file input
      const fileInput = modalEl.querySelector('input[type="file"]');
      if (fileInput) {
        fileInput.value = '';
      }
      // Reset image preview and upload progress for image modal
      if (modalEl.id === 'editImageModal') {
        const preview = document.getElementById('image-preview-container');
        const uploadProgress = document.getElementById('upload-progress');
        const progressBar = document.getElementById('progress-bar');
        if (preview) {
          preview.innerHTML = '<p class="text-muted small">Preview will appear here</p>';
        }
        if (uploadProgress) {
          uploadProgress.style.display = 'none';
        }
        if (progressBar) {
          progressBar.style.width = '0%';
        }
        // Reset drop zone setup flag
        const dropZone = document.getElementById('drop-zone');
        if (dropZone) {
          dropZone.dataset.setup = 'false';
        }
      }
    });
  });

  updateAuthUI(isAuthed);
  loadData();
})();

