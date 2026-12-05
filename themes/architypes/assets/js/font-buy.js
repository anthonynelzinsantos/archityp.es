(() => {
	const float = document.querySelector('.font-buy');
	const buttons = document.querySelectorAll('.license__buy');
	if (!float || !buttons.length || !('IntersectionObserver' in window)) return;
	const visible = new Set();
	const observer = new IntersectionObserver((entries) => {
		for (const entry of entries) {
			if (entry.isIntersecting) visible.add(entry.target);
			else visible.delete(entry.target);
		}
		float.classList.toggle('is-away', visible.size > 0);
	});
	buttons.forEach((button) => observer.observe(button));
})();
