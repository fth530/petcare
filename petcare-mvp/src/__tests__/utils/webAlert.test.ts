import { makeWebAlert } from '../../utils/webAlert';

describe('web stand-in for Alert.alert', () => {
  it('runs the delete button only when the confirm box is accepted', () => {
    const onDelete = jest.fn(); const onCancel = jest.fn();
    const buttons = [{ text: 'Cancel', style: 'cancel' as const, onPress: onCancel }, { text: 'Delete', style: 'destructive' as const, onPress: onDelete }];
    makeWebAlert(() => true, jest.fn())('Delete pet', 'Sure?', buttons);
    expect(onDelete).toHaveBeenCalledTimes(1);
    makeWebAlert(() => false, jest.fn())('Delete pet', 'Sure?', buttons);
    expect(onDelete).toHaveBeenCalledTimes(1);
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('shows a plain message when there is nothing to choose', () => {
    const tell = jest.fn(); const ask = jest.fn();
    makeWebAlert(ask, tell)('Invalid weight', 'Enter a number.');
    expect(tell).toHaveBeenCalledWith('Invalid weight\n\nEnter a number.');
    expect(ask).not.toHaveBeenCalled();
  });
});
