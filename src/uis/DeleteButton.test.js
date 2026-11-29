import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import DeleteButton from './DeleteButton';

test('library/template deletion requires typing the exact name', () => {
	const callback = jest.fn();
	const prompt = jest.fn().mockReturnValueOnce('wrong').mockReturnValueOnce('kit');
	render(<DeleteButton type='trigger' confirmString='kit' confirmLabel='library' callback={callback} prompt={prompt} />);
	const button = screen.getByLabelText('delete');

	fireEvent.click(button); fireEvent.click(button);
	expect(prompt).toHaveBeenCalledWith("Type 'kit' to delete this library");
	expect(callback).not.toHaveBeenCalled();

	fireEvent.click(button);
	expect(callback).toHaveBeenCalledTimes(1);
});

test('without a label the double click is unchanged', () => {
	const callback = jest.fn();
	render(<DeleteButton type='trigger' callback={callback} />);
	const button = screen.getByLabelText('delete');
	fireEvent.click(button); fireEvent.click(button);
	expect(callback).toHaveBeenCalledTimes(1);
});
