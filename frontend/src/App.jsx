import React, { useState, useEffect } from 'react';

import { Mail, RefreshCw, AlertTriangle, Layers } from 'lucide-react';

export default function App() {
  const [limit, setLimit] = useState(10);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);

  
  const [highRule, setHighRule] = useState("");
  const [mediumRule, setMediumRule] = useState("");
  const [lowRule, setLowRule] = useState("");


  useEffect(() => {
    const loadSavedSettings = async () => {
      try {
        const response = await fetch('http://localhost:8000/api/settings');
        if (response.ok) {
          const settings = await response.json();
          
          // Populate your textareas with what's stored in Supabase
          setHighRule(settings.high_rule);
          setMediumRule(settings.medium_rule);
          setLowRule(settings.low_rule);
          setLimit(settings.limit_count);
        }
      } catch (err) {
        console.error("Could not pull initial configuration from backend:", err);
      }
    };
    
    loadSavedSettings();
  }, []); // Run once when the app mounts

  const fetchTriageReport = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`http://localhost:8000/api/emails`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          limit: parseInt(limit),
          high_rule: highRule,
          medium_rule: mediumRule,
          low_rule: lowRule
        })
      });

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.detail || `Server responded with status ${response.status}`);
      }

      const result = await response.json();
      setData(result);
    } catch (err) {
      setError(err.message === "Failed to fetch" ? "Python server is completely offline." : err.message);
    } finally {
      setLoading(false);
    }
  };

  const getParsedMatrix = () => {
    if (!data?.summary) return [];
    try {
      // 1. Clean up accidental markdown code blocks if the LLM leaked them
      const cleanJsonString = data.summary.replace(/```json|```/g, "").trim();
      const parsedArray = JSON.parse(cleanJsonString);

      // 2. Define a strict weight matrix for sorting weights
      const priorityWeight = {
        'HIGH': 3,
        'MEDIUM': 2,
        'LOW': 1
      };

      // Sort the array descending
      return parsedArray.sort((a, b) => {
        const weightA = priorityWeight[a.priority?.toUpperCase()] || 0;
        const weightB = priorityWeight[b.priority?.toUpperCase()] || 0;
        return weightB - weightA;
      });

    } catch (e) {
      console.error("Failed to unpack LLM JSON matrices:", e);
      return [];
    }
  };

  const triageMatrix = getParsedMatrix();

  const getPriorityStyles = (priority) => {
    switch (priority?.toUpperCase()) {
      case 'HIGH':
        return { backgroundColor: '#fef2f2', borderColor: '#fee2e2', color: '#991b1b' };
      case 'MEDIUM':
        return { backgroundColor: '#fffbeb', borderColor: '#fef3c7', color: '#92400e' };
      default:
        return { backgroundColor: '#eff6ff', borderColor: '#dbeafe', color: '#1e40af' };
    }
  };


  const inputRowStyle = { display: 'flex', flexDirection: 'column', gap: '0.25rem', flex: 1 };
  const textareaStyle = { padding: '0.5rem', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '0.85rem', fontFamily: 'inherit', resize: 'vertical' };

  return (
    <div style={{ maxWidth: '1280px', margin: '0 auto', padding: '2rem', fontFamily: 'system-ui, sans-serif' }}>
      
      {/* Header section */}
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #e2e8f0', paddingBottom: '1.5rem', marginBottom: '1.5rem' }}>
        <div>
          <h1 style={{ fontSize: '2rem', fontWeight: 'bold', color: '#1e293b', margin: 0 }}>💼 Executive Inbox Triage</h1>
          <p style={{ color: '#64748b', margin: '0.25rem 0 0 0', fontSize: '0.9rem' }}>Local-first automation bypassing enterprise cloud locks</p>
        </div>
        
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
          <label style={{ color: '#475569', fontSize: '0.875rem', fontWeight: '600' }}>Scan Depth:</label>
          <input
            type="number"
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
            style={{ width: '60px', padding: '0.5rem', borderRadius: '6px', border: '1px solid #cbd5e1', textAlign: 'center' }}
          />
          <button
            onClick={fetchTriageReport}
            disabled={loading}
            style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', padding: '0.625rem 1.25rem', backgroundColor: loading ? '#93c5fd' : '#2563eb', color: 'white', border: 'none', borderRadius: '6px', cursor: loading ? 'not-allowed' : 'pointer', fontWeight: '600' }}
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
            {loading ? "Analyzing..." : "Sync & Triage"}
          </button>
        </div>
      </header>

      {/* Classification Matrix Rule Customizer Panel */}
      <section style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '1.25rem', marginBottom: '2rem' }}>
        <h3 style={{ margin: '0 0 1rem 0', fontSize: '1rem', color: '#334155', fontWeight: '600' }}>🛠️ Custom AI Sorting Instructions</h3>
        <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap' }}>
          <div style={inputRowStyle}>
            <label style={{ fontSize: '0.75rem', fontWeight: '700', color: '#ef4444' }}>🔴 HIGH PRIORITY IF:</label>
            <textarea value={highRule} onChange={(e) => setHighRule(e.target.value)} rows={2} style={textareaStyle} />
          </div>
          <div style={inputRowStyle}>
            <label style={{ fontSize: '0.75rem', fontWeight: '700', color: '#f59e0b' }}>🟡 MEDIUM PRIORITY IF:</label>
            <textarea value={mediumRule} onChange={(e) => setMediumRule(e.target.value)} rows={2} style={textareaStyle} />
          </div>
          <div style={inputRowStyle}>
            <label style={{ fontSize: '0.75rem', fontWeight: '700', color: '#3b82f6' }}>🔵 LOW PRIORITY IF:</label>
            <textarea value={lowRule} onChange={(e) => setLowRule(e.target.value)} rows={2} style={textareaStyle} />
          </div>
        </div>
      </section>

      {/* Error Banner */}
      {error && (
        <div style={{ display: 'flex', gap: '0.75rem', backgroundColor: '#fef2f2', border: '1px solid #fee2e2', padding: '1rem', borderRadius: '8px', color: '#991b1b', marginBottom: '2rem' }}>
          <AlertTriangle size={20} style={{ flexShrink: 0 }} />
          <div><strong>Sync Halted:</strong> {error}</div>
        </div>
      )}

      {/* Workspace Display Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: data ? '1fr 2fr' : '1fr', gap: '2rem' }}>
        
        {/* Left Column: Unread Cache */}
        <section style={{ backgroundColor: 'white', borderRadius: '8px', padding: '1.5rem', boxShadow: '0 1px 3px rgba(0,0,0,0.1)', border: '1px solid #f1f5f9' }}>
          <h2 style={{ fontSize: '1.25rem', color: '#334155', display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: 0, marginBottom: '1rem', paddingBottom: '0.5rem', borderBottom: '1px solid #f1f5f9' }}>
            <Mail size={20}/> Unread Queue
          </h2>
          {!data && !loading && <p style={{ color: '#94a3b8', fontSize: '0.9rem' }}>Click Sync to pull messages from your desktop application context window.</p>}
          {loading && <p style={{ color: '#64748b', fontSize: '0.9rem' }}>Querying local MAPI handles...</p>}
          
          {data?.emails.map((email, idx) => (
            <div key={idx} style={{ padding: '1rem 0', borderBottom: idx === data.emails.length - 1 ? 'none' : '1px solid #f1f5f9' }}>
              <div style={{ fontWeight: 'bold', color: '#1e293b', fontSize: '0.95rem' }}>{email.sender}</div>
              <div style={{ color: '#475569', fontSize: '0.9rem', margin: '0.25rem 0' }}>{email.subject}</div>
              <div style={{ color: '#94a3b8', fontSize: '0.75rem' }}>{email.received}</div>
            </div>
          ))}
        </section>

        {/* Right Column: Dynamic Cards Layout */}
        {data && (
          <section style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <h2 style={{ fontSize: '1.25rem', color: '#334155', display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0 }}>
              <Layers size={20}/> Llama-3 Triage Matrices
            </h2>
            
            {
              triageMatrix.map((item, idx) => {
                const badgeStyle = getPriorityStyles(item.priority);
                return (
                  <div key={idx} style={{ backgroundColor: 'white', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '1.25rem', boxShadow: '0 1px 3px rgba(0,0,0,0.05)', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: '1rem' }}>
                      <div>
                        <span style={{ fontSize: '0.7rem', fontWeight: '700', color: '#94a3b8', textTransform: 'uppercase' }}>From</span>
                        <h3 style={{ fontSize: '1rem', fontWeight: '700', color: '#1e293b', margin: 0 }}>{item.sender}</h3>
                      </div>
                      <span style={{ fontSize: '0.75rem', fontWeight: '700', padding: '0.25rem 0.75rem', borderRadius: '9999px', border: '1px solid', ...badgeStyle }}>
                        {item.priority}
                      </span>
                    </div>

                    <div>
                      <span style={{ fontSize: '0.7rem', fontWeight: '700', color: '#94a3b8', textTransform: 'uppercase' }}>Subject</span>
                      <p style={{ fontSize: '0.9rem', fontWeight: '500', color: '#334155', margin: 0 }}>{item.subject}</p>
                    </div>

                    <div style={{ backgroundColor: '#f8fafc', border: '1px solid #f1f5f9', padding: '0.75rem', borderRadius: '6px', fontSize: '0.85rem', color: '#475569', lineHeight: '1.4' }}>
                      <strong>Deadline:</strong> {item.deadline}
                    </div>

                    <div style={{ borderTop: '1px dashed #e2e8f0', display: 'flex', gap: '0.5rem', fontSize: '0.875rem', backgroundColor: '#f0fdf4', borderLeft: '4px solid #22c55e', padding: '0.75rem', borderRadius: '6px', color: '#14532d' }}>
                      <div style={{ fontWeight: '700', color: '#166534', flexShrink: 0 }}>⚡ Action Item:</div>
                      <div>{item.action_item}</div>
                    </div>

                  </div>
                );
              })
            }
          </section>
        )}
        
      </div>
    </div>
  );
}