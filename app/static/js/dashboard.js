// The server stores times in UTC; show them in the viewer's own time zone
function formatLocalTime(utc) {
    const d = new Date(utc);
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// The current theme's colours, for charts
function themeColors() {
    const styles = getComputedStyle(document.documentElement);
    return Object.fromEntries(['accent', 'text', 'muted', 'bg']
        .map(name => [name, styles.getPropertyValue(`--color-${name}`).trim()]));
}

document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll('time[datetime]').forEach(el => {
        el.textContent = formatLocalTime(el.dateTime);
    });

    // Fetch stats from local API
    fetch('/api/test/history')
        .then(res => res.json())
        .then(data => {
            if (!data || data.length === 0) return;
            
            // Truncate to last 15 tests for clarity on chart
            const recentData = data.slice(-15);
            
            const labels = recentData.map((d, index) => `#${index + 1}`);
            const wpmValues = recentData.map(d => d.wpm);
            const accValues = recentData.map(d => d.accuracy);
            
            const ctx = document.getElementById('wpmChart').getContext('2d');
            
            const { accent, text, muted, bg } = themeColors();
            
            const accentGradient = ctx.createLinearGradient(0, 0, 0, 300);
            accentGradient.addColorStop(0, `${accent}66`);
            accentGradient.addColorStop(1, `${accent}00`);
            
            new Chart(ctx, {
                type: 'line',
                data: {
                    labels: labels,
                    datasets: [
                        {
                            label: 'WPM Speed',
                            data: wpmValues,
                            borderColor: accent,
                            borderWidth: 3,
                            pointBackgroundColor: accent,
                            pointBorderColor: '#ffffff',
                            pointBorderWidth: 1.5,
                            pointRadius: 4,
                            pointHoverRadius: 6,
                            fill: true,
                            backgroundColor: accentGradient,
                            tension: 0.35,
                            yAxisID: 'y'
                        },
                        {
                            label: 'Accuracy (%)',
                            data: accValues,
                            borderColor: text,
                            borderWidth: 1.5,
                            borderDash: [4, 4],
                            pointBackgroundColor: text,
                            pointRadius: 2,
                            pointHoverRadius: 4,
                            fill: false,
                            tension: 0.1,
                            yAxisID: 'y1',
                            hidden: true // User can click legend to show
                        }
                    ]
                },
                options: {
                    responsive: true,
                    maintainAspectRatio: false,
                    plugins: {
                        legend: {
                            labels: {
                                color: muted,
                                font: { family: 'Outfit', size: 12 }
                            }
                        },
                        tooltip: {
                            padding: 12,
                            titleFont: { family: 'Outfit', size: 13 },
                            bodyFont: { family: 'Outfit', size: 12 },
                            backgroundColor: bg,
                            titleColor: text,
                            bodyColor: text,
                            borderColor: 'rgba(255,255,255,0.08)',
                            borderWidth: 1,
                            callbacks: {
                                title: function(context) {
                                    const index = context[0].dataIndex;
                                    return `Test Taken on ${formatLocalTime(recentData[index].timestamp)}`;
                                }
                            }
                        }
                    },
                    scales: {
                        x: {
                            grid: { color: 'rgba(255, 255, 255, 0.02)' },
                            ticks: { color: muted, font: { family: 'JetBrains Mono' } }
                        },
                        y: {
                            position: 'left',
                            grid: { color: 'rgba(255, 255, 255, 0.03)' },
                            ticks: { color: accent, font: { family: 'JetBrains Mono' } },
                            title: { display: true, text: 'WPM', color: accent }
                        },
                        y1: {
                            position: 'right',
                            grid: { display: false },
                            ticks: { color: text, font: { family: 'JetBrains Mono' } },
                            title: { display: true, text: 'Accuracy %', color: text },
                            min: 0,
                            max: 100
                        }
                    }
                }
            });

            // Heatmap logic
            const heatmapGrid = document.getElementById('heatmap-grid');
            if (heatmapGrid) {
                // Helper function to format date as YYYY-MM-DD
                const formatDate = (d) => {
                    const yyyy = d.getFullYear();
                    const mm = String(d.getMonth() + 1).padStart(2, '0');
                    const dd = String(d.getDate()).padStart(2, '0');
                    return `${yyyy}-${mm}-${dd}`;
                };

                const today = new Date();
                today.setHours(12, 0, 0, 0); // Midday to prevent DST shifts
                
                // Sunday of 52 weeks ago
                const startDay = new Date(today);
                startDay.setDate(today.getDate() - 364);
                const dayOfWeek = startDay.getDay();
                startDay.setDate(startDay.getDate() - dayOfWeek); // Move to Sunday
                startDay.setHours(12, 0, 0, 0);
                
                // Create test counts map
                const testCounts = {};
                let totalTestsInLastYear = 0;
                
                const oneYearAgo = new Date(today);
                oneYearAgo.setDate(today.getDate() - 365);
                oneYearAgo.setHours(0, 0, 0, 0);
                
                data.forEach(test => {
                    if (test.timestamp) {
                        const dateStr = formatDate(new Date(test.timestamp));
                        testCounts[dateStr] = (testCounts[dateStr] || 0) + 1;
                    }
                });
                
                // Loop from startDay to end of this week (Saturday)
                const tempDate = new Date(startDay);
                tempDate.setHours(12, 0, 0, 0);
                const endRangeDate = new Date(today);
                endRangeDate.setDate(endRangeDate.getDate() + (6 - endRangeDate.getDay()));
                endRangeDate.setHours(12, 0, 0, 0);
                
                while (tempDate <= endRangeDate) {
                    const dateStr = formatDate(tempDate);
                    const count = testCounts[dateStr] || 0;
                    
                    const compareDate = new Date(tempDate);
                    compareDate.setHours(0, 0, 0, 0);
                    if (compareDate >= oneYearAgo && compareDate <= today) {
                        totalTestsInLastYear += count;
                    }
                    
                    const dayBlock = document.createElement('div');
                    dayBlock.className = 'w-full aspect-square rounded-[2px] transition-all tooltip-custom border border-transparent';
                    
                    // Select color and opacity based on count
                    let bgColor = 'rgba(255, 255, 255, 0.03)';
                    let borderColor = 'rgba(255, 255, 255, 0.05)';
                    let opacity = '1';
                    
                    if (count > 0) {
                        borderColor = 'transparent';
                        bgColor = 'var(--color-accent)';
                        if (count === 1) opacity = '0.25';      // Level 1
                        else if (count <= 3) opacity = '0.5';    // Level 2
                        else if (count <= 6) opacity = '0.75';   // Level 3
                        else opacity = '1';                      // Level 4
                    }
                    
                    dayBlock.style.backgroundColor = bgColor;
                    dayBlock.style.borderColor = borderColor;
                    dayBlock.style.opacity = opacity;
                    
                    // Date label formatting
                    const options = { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' };
                    const prettyDate = tempDate.toLocaleDateString('en-US', options);
                    dayBlock.setAttribute('data-tooltip', `${count} test${count !== 1 ? 's' : ''} completed on ${prettyDate}`);
                    
                    heatmapGrid.appendChild(dayBlock);
                    
                    // Increment day
                    tempDate.setDate(tempDate.getDate() + 1);
                    tempDate.setHours(12, 0, 0, 0);
                }
                
                const summaryEl = document.getElementById('heatmap-summary');
                if (summaryEl) {
                    summaryEl.textContent = `${totalTestsInLastYear} test${totalTestsInLastYear !== 1 ? 's' : ''} within 365 days`;
                }
            }
        });
});
