document.querySelectorAll('.article-body table').forEach(table => {
	const wrapper = document.createElement('div')
	wrapper.className = 'table-wrapper'
	table.parentNode.insertBefore(wrapper, table)
	wrapper.appendChild(table)
})
